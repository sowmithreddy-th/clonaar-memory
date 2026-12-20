import { type VerdictCache, verdictKey } from './cache.js';
import type { ClassifierModel } from './model.js';
import { PROMPT_VERSION } from './prompts.js';
import { numberStatements, parseNumberedVerdicts } from './verdicts.js';

/** A verdict for a statement the check could not judge. Callers treat it as the private outcome. */
export interface FailedVerdict {
  readonly status: 'failed';
}

/** How one check asks the model and reads its answers. */
export interface CheckDefinition<V extends { readonly status: string }> {
  readonly name: string;
  readonly prompt: string;
  /**
   * Turns one entry of the model's `verdicts` array into a verdict, or a failed verdict when the
   * entry does not answer the question. Must not throw.
   */
  read(entry: Record<string, unknown>): V | FailedVerdict;
  /** Whether a verdict may be cached: it was decided with certainty. */
  isSettled(verdict: V | FailedVerdict): boolean;
  /** Checks a value read back from the cache. */
  isVerdict(value: unknown): value is V;
}

export interface CheckOptions {
  readonly model: ClassifierModel;
  readonly cache?: VerdictCache | undefined;
  readonly signal?: AbortSignal | undefined;
  /** Most statements sent in one request. */
  readonly maxBatchSize: number;
  /** Most characters of statements sent in one request. */
  readonly maxBatchChars: number;
  /** Told of every request that failed (a wrong key, a timeout, a model that is down). */
  readonly onError?: ((error: unknown) => void) | undefined;
}

/** Calls an error hook, which must never break the check it reports on. */
export function report(onError: ((error: unknown) => void) | undefined, error: unknown): void {
  try {
    onError?.(error);
  } catch {
    // The hook's own failure is the caller's to see in its own code.
  }
}

const FAILED: FailedVerdict = Object.freeze({ status: 'failed' });

/**
 * Runs a check over statements and returns one verdict per statement, in order.
 *
 * Statements are sent in batches. When a batch reply cannot be matched to its statements with
 * certainty, or the request fails, each statement in it is asked on its own; a statement whose
 * own request fails gets a failed verdict. Duplicates are asked once and cached verdicts are not
 * asked again.
 */
export async function runCheck<V extends { readonly status: string }>(
  definition: CheckDefinition<V>,
  statements: readonly string[],
  options: CheckOptions,
): Promise<Array<V | FailedVerdict>> {
  const results = new Array<V | FailedVerdict>(statements.length).fill(FAILED);
  const pending = new Map<string, { statement: string; indexes: number[] }>();

  for (const [index, raw] of statements.entries()) {
    const statement = raw.trim();
    const key = await verdictKey(definition.name, PROMPT_VERSION, statement, options.model.name);
    const queued = pending.get(key);
    if (queued) {
      queued.indexes.push(index);
      continue;
    }
    const cached = await readCache(options.cache, key);
    if (definition.isVerdict(cached)) {
      results[index] = cached;
      continue;
    }
    pending.set(key, { statement, indexes: [index] });
  }

  const batches = toBatches([...pending.entries()], options);
  for (const [at, batch] of batches.entries()) {
    if (options.signal?.aborted) {
      // The time limit passed (or the caller cancelled) before these were asked: they stay failed,
      // so private, and the caller hears it once rather than not at all.
      const left = batches.slice(at).reduce((count, rest) => count + rest.length, 0);
      report(
        options.onError,
        new Error(
          `Stopped before asking about ${left} statements: ${String(options.signal.reason)}`,
        ),
      );
      break;
    }
    const verdicts = await askBatch(
      definition,
      batch.map(([, item]) => item.statement),
      options,
    );
    for (const [position, [key, item]] of batch.entries()) {
      const verdict = verdicts[position] ?? FAILED;
      for (const index of item.indexes) {
        results[index] = verdict;
      }
      if (definition.isSettled(verdict)) {
        await writeCache(options.cache, key, verdict);
      }
    }
  }

  return results;
}

async function askBatch<V extends { readonly status: string }>(
  definition: CheckDefinition<V>,
  statements: readonly string[],
  options: CheckOptions,
): Promise<Array<V | FailedVerdict>> {
  const verdicts = await ask(definition, statements, options);
  if (verdicts) {
    return verdicts;
  }
  if (statements.length === 1 || options.signal?.aborted) {
    return statements.map(() => FAILED);
  }
  return Promise.all(
    statements.map(
      async (statement) => (await ask(definition, [statement], options))?.[0] ?? FAILED,
    ),
  );
}

async function ask<V extends { readonly status: string }>(
  definition: CheckDefinition<V>,
  statements: readonly string[],
  options: CheckOptions,
): Promise<Array<V | FailedVerdict> | undefined> {
  if (options.signal?.aborted) {
    return undefined;
  }
  try {
    const reply = await untilAborted(
      options.model.complete({
        system: definition.prompt,
        user: numberStatements(statements),
        ...(options.signal ? { signal: options.signal } : {}),
      }),
      options.signal,
    );
    return parseNumberedVerdicts(reply, statements.length)?.map((entry) => definition.read(entry));
  } catch (error) {
    report(options.onError, error);
    return undefined;
  }
}

/**
 * Settles with the promise, or rejects as soon as the signal aborts, so a model that ignores the
 * signal cannot hold the filter past its time limit.
 */
function untilAborted<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) {
    return promise;
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

function toBatches<T extends [string, { statement: string }]>(
  items: readonly T[],
  options: Pick<CheckOptions, 'maxBatchSize' | 'maxBatchChars'>,
): T[][] {
  const batches: T[][] = [];
  let current: T[] = [];
  let characters = 0;
  for (const item of items) {
    const length = item[1].statement.length;
    if (
      current.length > 0 &&
      (current.length >= options.maxBatchSize || characters + length > options.maxBatchChars)
    ) {
      batches.push(current);
      current = [];
      characters = 0;
    }
    current.push(item);
    characters += length;
  }
  if (current.length > 0) {
    batches.push(current);
  }
  return batches;
}

async function readCache(cache: VerdictCache | undefined, key: string): Promise<unknown> {
  try {
    return await cache?.get(key);
  } catch {
    return undefined;
  }
}

async function writeCache(cache: VerdictCache | undefined, key: string, value: unknown) {
  try {
    await cache?.set(key, value);
  } catch {
    // A cache that cannot be written only costs a repeated request.
  }
}
