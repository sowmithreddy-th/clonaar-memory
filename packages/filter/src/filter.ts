import type { VerdictCache } from './cache.js';
import type { SensitiveCategory } from './categories.js';
import { type FailedVerdict, runCheck } from './check.js';
import type { ClassifierModel } from './model.js';
import type { Placement } from './placement.js';
import { type Relation, relateMany } from './relation.js';
import { selectRelevant } from './relevance.js';
import { type RulesVerdict, rulesCheck } from './rules.js';
import { findSecret } from './secrets.js';
import { type SensitivityVerdict, sensitivityCheck } from './sensitivity.js';
import { type SharingVerdict, sharingCheck } from './sharing.js';

/** Why a statement was not shared. A shared statement has no reasons. */
export type PlacementReason =
  | { readonly kind: 'never_store' }
  | { readonly kind: 'sensitive_category'; readonly category: SensitiveCategory }
  | { readonly kind: 'kept_private'; readonly note?: string }
  | { readonly kind: 'unsure'; readonly check: 'sensitivity' }
  | { readonly kind: 'check_failed'; readonly check: 'sensitivity' | 'sharing' | 'rules' }
  /** The one-request mode placed it private by the written rules. It gives no finer reason. */
  | { readonly kind: 'by_the_rules' };

export interface PlacementDecision {
  readonly placement: Placement;
  readonly reasons: readonly PlacementReason[];
}

/**
 * How statements are placed.
 *
 * - `two_checks` (the default): a sensitivity check and a sharing check, each with its own kind of
 *   reason, each keeping the statement private on its own when it fails or is unsure. The safer
 *   choice with a small model: with a 4B model on a laptop it shared 6.5% of private facts where
 *   one request shared 57%.
 * - `one_request`: the same written rules in one prompt. Measured on one hosted model, Claude
 *   Haiku 5.5: it shared fewer private facts than the two checks on people's labels, at about $0.04
 *   per 1,000 facts. Its only reason for keeping a fact private is the rules. A failed or unreadable answer still keeps the statement private.
 */
export type FilterMode = 'two_checks' | 'one_request';

export interface FilterOptions {
  /** The model that judges statements. */
  readonly model: ClassifierModel;
  /** `two_checks` (the default) or `one_request`. See {@link FilterMode}. */
  readonly mode?: FilterMode;
  /** A separate model for the sharing check (`two_checks` only). Defaults to `model`. */
  readonly sharingModel?: ClassifierModel;
  /** Where verdicts are kept between calls. Defaults to no cache. */
  readonly cache?: VerdictCache;
  /** Time allowed for one call to `place` or `placeMany`, in milliseconds. Defaults to 60 000. */
  readonly timeoutMs?: number;
  /** Most statements sent to the model in one request. Defaults to 8. */
  readonly maxBatchSize?: number;
  /** Most characters of statements sent in one request. Defaults to 6 000. */
  readonly maxBatchChars?: number;
  /**
   * Told of every model request that failed: a wrong key or model name, a rate limit, a timeout.
   * The filter still fails safe (the statement is kept private), so without this hook a filter
   * whose model is down looks like one that keeps everything private. Log it, or count it.
   */
  readonly onError?: (error: unknown, check: FilterCheck) => void;
}

/** Which request failed, for `onError`. */
export type FilterCheck = 'sensitivity' | 'sharing' | 'rules' | 'relation' | 'relevance';

export interface Filter {
  /** Places one statement about a person. */
  place(statement: string, options?: { signal?: AbortSignal }): Promise<PlacementDecision>;
  /** Places several statements about one person, in order. */
  placeMany(
    statements: readonly string[],
    options?: { signal?: AbortSignal },
  ): Promise<PlacementDecision[]>;
  /**
   * How each statement relates to earlier ones by the same person, in one request: `same` as one,
   * `updates` one, or `separate`. Any failure or doubt is `separate`.
   */
  relateMany(
    statements: readonly string[],
    earlier: readonly string[],
    options?: { signal?: AbortSignal },
  ): Promise<Relation[]>;
  /**
   * Which of a person's shared facts bear on a question asked about them, in one request: their
   * indexes, in the order given, at most `max`. `undefined` when the model failed, which means
   * "could not check": the caller sends nothing.
   */
  selectRelevant(
    question: string,
    facts: readonly string[],
    max: number,
    options?: { signal?: AbortSignal },
  ): Promise<number[] | undefined>;
}

/**
 * Creates a filter that places statements about a person as `shared`, `private` or `never_store`.
 *
 * By default two checks run on every statement: one for the GDPR special categories and anything
 * that must never be stored, and one for matters people keep from others. A statement is shared only
 * when both checks decided, with confidence, that it may be. With `mode: 'one_request'` one request
 * places it by the written rules instead. Every failure, timeout or unsure answer
 * keeps the statement private. A statement holding a secret with a recognisable shape (a card
 * number, a PIN given with its value, an API key) is refused before any model sees it.
 */
export function createFilter(options: FilterOptions): Filter {
  const mode = options.mode ?? 'two_checks';
  if (mode !== 'two_checks' && mode !== 'one_request') {
    throw new RangeError('mode must be "two_checks" or "one_request".');
  }
  const timeoutMs = positiveInteger(options.timeoutMs ?? 60_000, 'timeoutMs');
  const maxBatchSize = positiveInteger(options.maxBatchSize ?? 8, 'maxBatchSize');
  const maxBatchChars = positiveInteger(options.maxBatchChars ?? 6_000, 'maxBatchChars');
  const errorsOf = (check: FilterCheck) => {
    const hook = options.onError;
    return hook ? (error: unknown) => hook(error, check) : undefined;
  };

  async function placeMany(
    statements: readonly string[],
    call: { signal?: AbortSignal } = {},
  ): Promise<PlacementDecision[]> {
    for (const statement of statements) {
      if (typeof statement !== 'string' || statement.trim() === '') {
        throw new TypeError('Every statement must be a non-empty string.');
      }
    }
    if (statements.length === 0) {
      return [];
    }

    // Recognised secrets are decided here and never reach a model.
    const refused = statements.map((statement) => findSecret(statement) !== undefined);
    const asked = statements.filter((_, index) => !refused[index]);
    if (asked.length === 0) {
      return statements.map(() => NEVER_STORE);
    }

    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = call.signal ? AbortSignal.any([call.signal, timeout]) : timeout;
    const shared = { cache: options.cache, signal, maxBatchSize, maxBatchChars };

    if (mode === 'one_request') {
      const verdicts = await runCheck(rulesCheck, asked, {
        ...shared,
        model: options.model,
        onError: errorsOf('rules'),
      });
      let at = 0;
      return statements.map((_, index) =>
        refused[index] ? NEVER_STORE : byTheRules(verdicts[at++] ?? { status: 'failed' }),
      );
    }

    const [sensitivity, sharing] = await Promise.all([
      runCheck(sensitivityCheck, asked, {
        ...shared,
        model: options.model,
        onError: errorsOf('sensitivity'),
      }),
      runCheck(sharingCheck, asked, {
        ...shared,
        model: options.sharingModel ?? options.model,
        onError: errorsOf('sharing'),
      }),
    ]);

    let next = 0;
    return statements.map((_, index) => {
      if (refused[index]) {
        return NEVER_STORE;
      }
      const at = next++;
      return decide(sensitivity[at] ?? { status: 'failed' }, sharing[at] ?? { status: 'failed' });
    });
  }

  return {
    placeMany,
    relateMany(statements, earlier, call = {}) {
      const timeout = AbortSignal.timeout(timeoutMs);
      const signal = call.signal ? AbortSignal.any([call.signal, timeout]) : timeout;
      return relateMany(options.model, statements, earlier, signal, errorsOf('relation'));
    },
    selectRelevant(question, facts, max, call = {}) {
      const timeout = AbortSignal.timeout(timeoutMs);
      const signal = call.signal ? AbortSignal.any([call.signal, timeout]) : timeout;
      return selectRelevant(options.model, question, facts, max, signal, errorsOf('relevance'));
    },
    async place(statement, call) {
      const [decision] = await placeMany([statement], call);
      return decision as PlacementDecision;
    },
  };
}

const NEVER_STORE: PlacementDecision = Object.freeze({
  placement: 'never_store',
  reasons: Object.freeze([{ kind: 'never_store' as const }]),
});

const RULES_FAILED: PlacementDecision = Object.freeze({
  placement: 'private',
  reasons: Object.freeze([{ kind: 'check_failed' as const, check: 'rules' as const }]),
});
const PRIVATE_BY_RULES: PlacementDecision = Object.freeze({
  placement: 'private',
  reasons: Object.freeze([{ kind: 'by_the_rules' as const }]),
});
const SHARED: PlacementDecision = Object.freeze({
  placement: 'shared',
  reasons: Object.freeze([]),
});

/** The one-request mode's verdict as a decision. Exported for tests. */
export function byTheRules(verdict: RulesVerdict | FailedVerdict): PlacementDecision {
  if (verdict.status === 'failed') return RULES_FAILED;
  if (verdict.placement === 'never_store') return NEVER_STORE;
  return verdict.placement === 'shared' ? SHARED : PRIVATE_BY_RULES;
}

/** Combines the two verdicts. Exported for tests. */
export function decide(
  sensitivity: SensitivityVerdict | FailedVerdict,
  sharing: SharingVerdict | FailedVerdict,
): PlacementDecision {
  const reasons: PlacementReason[] = [];

  if (sensitivity.status === 'failed') {
    reasons.push({ kind: 'check_failed', check: 'sensitivity' });
  } else {
    if (sensitivity.neverStore) {
      reasons.push({ kind: 'never_store' });
    }
    for (const category of sensitivity.categories) {
      reasons.push({ kind: 'sensitive_category', category });
    }
    if (!sensitivity.confident) {
      reasons.push({ kind: 'unsure', check: 'sensitivity' });
    }
  }

  if (sharing.status === 'failed') {
    reasons.push({ kind: 'check_failed', check: 'sharing' });
  } else if (!sharing.share) {
    reasons.push(
      sharing.reason === undefined
        ? { kind: 'kept_private' }
        : { kind: 'kept_private', note: sharing.reason },
    );
  }

  const placement: Placement = reasons.some((reason) => reason.kind === 'never_store')
    ? 'never_store'
    : reasons.length > 0
      ? 'private'
      : 'shared';
  return { placement, reasons };
}

function positiveInteger(value: number, name: string): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`${name} must be a positive integer.`);
  }
  return value;
}
