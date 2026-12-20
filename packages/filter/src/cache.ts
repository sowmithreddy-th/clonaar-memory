/**
 * Storage for verdicts, so the same statement is not sent to the model twice. Implement it over
 * Redis or a database to share verdicts between processes; `MemoryVerdictCache` keeps them in
 * memory.
 *
 * Only settled verdicts are stored. A verdict reached because a check failed or was unsure is
 * never cached, so a passing failure is retried instead of being remembered.
 */
export interface VerdictCache {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

/** A least-recently-used cache held in memory. */
export class MemoryVerdictCache implements VerdictCache {
  readonly #entries = new Map<string, unknown>();

  constructor(readonly maxEntries = 10_000) {
    if (!Number.isInteger(maxEntries) || maxEntries < 1) {
      throw new RangeError('maxEntries must be a positive integer.');
    }
  }

  get size(): number {
    return this.#entries.size;
  }

  async get(key: string): Promise<unknown> {
    if (!this.#entries.has(key)) {
      return undefined;
    }
    const value = this.#entries.get(key);
    this.#entries.delete(key);
    this.#entries.set(key, value);
    return value;
  }

  async set(key: string, value: unknown): Promise<void> {
    this.#entries.delete(key);
    if (this.#entries.size >= this.maxEntries) {
      const oldest = this.#entries.keys().next();
      if (!oldest.done) {
        this.#entries.delete(oldest.value);
      }
    }
    this.#entries.set(key, value);
  }
}

/**
 * The cache key for a statement judged by one model. Case, repeated whitespace and trailing
 * punctuation are ignored; nothing that could change the meaning is. The model's name is part of
 * the key, so switching models, or two apps sharing one cache with different models, never reuses
 * another model's verdicts.
 */
export async function verdictKey(
  check: string,
  version: string,
  statement: string,
  model: string,
): Promise<string> {
  const normalized = statement
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?,;:]+$/, '');
  // Web Crypto, so the filter also runs in a browser. The Python filter makes the same keys.
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${model}\n${normalized}`),
  );
  const digest = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 40);
  return `clonaar:filter:${check}:v${version}:${digest}`;
}
