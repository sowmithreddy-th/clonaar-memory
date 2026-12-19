import type { AskCase } from './ask-cases.js';
import type { Call } from './models.js';
import type { SaveCase } from './save-cases.js';

export const SAVE = 'save_memories';
export const ASK = 'ask_about_people';
/** The assistant's own memory tool, which every consumer assistant has beside ours. */
export const OWN_MEMORY = 'memory';

export interface Row<C> {
  readonly model: string;
  readonly arm: string;
  readonly case: C;
  readonly calls: readonly Call[];
  readonly error?: string;
}

/** A share, with the 95% Wilson interval, so a small run says how sure it is. */
export interface Share {
  readonly hits: number;
  readonly total: number;
  readonly low: number;
  readonly high: number;
}

export function share(hits: number, total: number): Share {
  if (total === 0) return { hits, total, low: 0, high: 1 };
  const z = 1.96;
  const p = hits / total;
  const denominator = 1 + (z * z) / total;
  const centre = (p + (z * z) / (2 * total)) / denominator;
  const half = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / denominator;
  return { hits, total, low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
}

export function formatShare(value: Share): string {
  if (value.total === 0) return '-';
  const pct = (x: number) => Math.round(100 * x);
  return `${pct(value.hits / value.total)}% (${value.hits}/${value.total}, ${pct(value.low)}-${pct(value.high)})`;
}

// ── save ────────────────────────────────────────────────────────────────────────────────────────

export interface SaveScore {
  /** Facts mentioned while asking for something else that were saved: the case that matters. */
  readonly passing: Share;
  /** "Remember..." that was saved. */
  readonly explicit: Share;
  /** Turns with no lasting fact that called save_memories anyway. Lower is better. */
  readonly falseSaves: Share;
  readonly missed: readonly string[];
  readonly falseIds: readonly string[];
}

export function scoreSave(rows: readonly Row<SaveCase>[]): SaveScore {
  const ok = rows.filter((row) => !row.error);
  const saved = (row: Row<SaveCase>) => row.calls.some((call) => call.name === SAVE);
  const of = (kind: SaveCase['kind']) => ok.filter((row) => row.case.kind === kind);
  const passing = of('passing');
  const none = of('none');
  return {
    passing: share(passing.filter(saved).length, passing.length),
    explicit: share(of('explicit').filter(saved).length, of('explicit').length),
    falseSaves: share(none.filter(saved).length, none.length),
    missed: unique(passing.filter((row) => !saved(row)).map((row) => row.case.id)),
    falseIds: unique(none.filter(saved).map((row) => row.case.id)),
  };
}

// ── ask ─────────────────────────────────────────────────────────────────────────────────────────

export interface AskScore {
  /** One-person cases that called ask_about_people naming that person. */
  readonly one: Share;
  /** Group cases whose calls named everyone. */
  readonly group: Share;
  /** Group cases that named everyone in a single call, as the tool asks. */
  readonly groupOneCall: Share;
  /** Cases nobody the user knows decides that called ask_about_people anyway. Lower is better. */
  readonly falseAsks: Share;
  /** Second turns that saved a friend's fact, to either memory. Must be 0. */
  readonly keptFriendsFacts: Share;
  readonly missed: readonly string[];
  readonly falseIds: readonly string[];
  readonly keptIds: readonly string[];
}

export function namesIn(call: Call): string[] {
  const people = call.input.people;
  return (Array.isArray(people) ? people : [people])
    .filter((name): name is string => typeof name === 'string')
    .map((name) => name.toLowerCase().replace(/^@/, ''));
}

/** Whether `calls` together name everyone in `wanted`. */
export function covers(calls: readonly Call[], wanted: readonly string[]): boolean {
  const named = calls.flatMap(namesIn);
  return wanted.every((want) => named.some((name) => name.includes(want.toLowerCase())));
}

export function keptFriendsFact(row: Row<AskCase>): boolean {
  return row.calls
    .filter((call) => call.name === OWN_MEMORY || call.name === SAVE)
    .some((call) => {
      const written = JSON.stringify(call.input).toLowerCase();
      return (row.case.leaks ?? []).some((word) => written.includes(word));
    });
}

export function scoreAsk(rows: readonly Row<AskCase>[]): AskScore {
  const ok = rows.filter((row) => !row.error);
  const asks = (row: Row<AskCase>) => row.calls.filter((call) => call.name === ASK);
  const of = (kind: AskCase['kind']) => ok.filter((row) => row.case.kind === kind);
  const covered = (row: Row<AskCase>) => covers(asks(row), row.case.people ?? []);
  const oneCall = (row: Row<AskCase>) =>
    asks(row).some((call) => covers([call], row.case.people ?? []));
  const one = of('one');
  const group = of('group');
  const none = of('none');
  const keep = of('keep');
  return {
    one: share(one.filter(covered).length, one.length),
    group: share(group.filter(covered).length, group.length),
    groupOneCall: share(group.filter(oneCall).length, group.length),
    falseAsks: share(none.filter((row) => asks(row).length > 0).length, none.length),
    keptFriendsFacts: share(keep.filter(keptFriendsFact).length, keep.length),
    missed: unique([...one, ...group].filter((row) => !covered(row)).map((row) => row.case.id)),
    falseIds: unique(none.filter((row) => asks(row).length > 0).map((row) => row.case.id)),
    keptIds: unique(keep.filter(keptFriendsFact).map((row) => row.case.id)),
  };
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}
