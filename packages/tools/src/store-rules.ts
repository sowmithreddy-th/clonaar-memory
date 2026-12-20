import type { FactToSave, OwnFact, Person } from './tools.js';

/**
 * The rules both ready-made stores follow, in one place, so a fact, a name or a recall reads the same
 * whichever store holds it.
 */

/** The context the ready-made stores read: whose assistant is calling. Your own sign-in decides it. */
export interface StoreContext {
  readonly userId: string;
}

/** Everything a ready-made store holds, as plain JSON. */
export interface MemoryStoreSnapshot {
  readonly version: 1;
  readonly people: readonly Person[];
  readonly facts: ReadonlyArray<{
    readonly userId: string;
    readonly text: string;
    readonly placement: FactToSave['placement'];
    readonly savedAt: string;
    /** Set when a later fact replaced this one: kept, but out of every read. */
    readonly replacedBy?: string;
  }>;
  readonly shares: ReadonlyArray<{ readonly from: string; readonly to: string }>;
}

export const DEFAULT_RECALL_LIMIT = 20;

/** Lowercase, single spaces, no trailing full stop: "Is vegan." and "is  vegan" are one fact. */
export const sameText = (text: string) =>
  text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!]+$/, '')
    .toLowerCase();

/** How a name is written by the user: "@Sam", " sam " and "Sam" are one name. */
export const sameName = (name: string) =>
  name.trim().replace(/^@/, '').replace(/\s+/g, ' ').toLowerCase();

/** The words of a text worth matching on: three letters or more, lowercase. */
const words = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);

export function checkId(id: string, what: string): string {
  if (typeof id !== 'string' || id.trim() === '') {
    throw new TypeError(`${what} must be a non-empty string.`);
  }
  return id.trim();
}

export function checkRecallLimit(limit: number | undefined): number {
  const value = limit ?? DEFAULT_RECALL_LIMIT;
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError('recallLimit must be a whole number of 1 or more.');
  }
  return value;
}

/**
 * The one person a name means among those the user may ask about: by id, full name or `@id`, or by
 * first name when only one of them has it. None, or more than one, is `undefined`.
 */
export function pickPerson(candidates: readonly Person[], name: string): Person | undefined {
  const wanted = sameName(name);
  const exact = candidates.filter(
    (person) => sameName(person.id) === wanted || sameName(person.name) === wanted,
  );
  const matches =
    exact.length > 0
      ? exact
      : candidates.filter((person) => sameName(person.name).split(' ')[0] === wanted);
  return matches.length === 1 ? matches[0] : undefined;
}

/**
 * No search index: of facts given newest first, those sharing more words with the request come first,
 * then the newest, at most `limit`.
 */
export function rankForRecall(newestFirst: readonly OwnFact[], question: string, limit: number) {
  const asked = words(question);
  const overlap = (text: string) => [...words(text)].filter((word) => asked.has(word)).length;
  return newestFirst
    .map((fact, order) => ({ fact, order, score: overlap(fact.text) }))
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map(({ fact }) => fact);
}

/** Sorted by name, the way both stores list people. */
export const byName = (a: Person, b: Person) => a.name.localeCompare(b.name);
