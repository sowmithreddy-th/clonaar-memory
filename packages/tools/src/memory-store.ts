import {
  byName,
  checkId,
  checkRecallLimit,
  type MemoryStoreSnapshot,
  pickPerson,
  rankForRecall,
  type StoreContext,
  sameText,
} from './store-rules.js';
import type {
  FactToSave,
  MemoryStore,
  OwnFact,
  Person,
  PersonLookup,
  SaveOutcome,
} from './tools.js';

/**
 * What both ready-made stores offer: the five functions the tools call, plus the people, who shares
 * with whom, and a way to delete a fact. `createMemoryStore` and `createSqliteStore` (from
 * `@clonaar/tools/sqlite`) both return one, so code written against one runs on the other.
 */
export interface ReadyMadeStore extends Required<MemoryStore<StoreContext>> {
  /** Adds someone, or renames them. Unknown ids are also added the first time they are used. */
  addPerson(id: string, name: string): void;
  /**
   * Lets `to` ask about `from`: `to`'s assistant may read the facts `from` saved as shared, never
   * their private ones. One way only; call it twice for both ways.
   */
  share(from: string, to: string): void;
  /** Undoes `share(from, to)`. From then on `from` reads as not available to `to`. */
  stopSharing(from: string, to: string): void;
  /**
   * Deletes one of a person's facts, with any copy of it set aside by a later fact. Returns whether
   * there was such a fact.
   */
  forget(userId: string, text: string): boolean;
  /** Everything in the store, as plain JSON: to keep, to move, or to pass back as `from`. */
  snapshot(): MemoryStoreSnapshot;
}

/**
 * A ready-made store, so the tools work in a minute with no database: people, their facts, and who
 * shares with whom.
 *
 * It keeps everything in memory, and everything is lost when the process exits. It is for trying the
 * tools, for tests and for demos. To keep facts in a file, use `createSqliteStore` from
 * `@clonaar/tools/sqlite`; for a production app, write the five functions of `MemoryStore` over your
 * own database. The tools cannot tell the difference.
 *
 * ```ts
 * const store = createMemoryStore();
 * store.addPerson('sam', 'Sam');
 * store.share('sam', 'ravi'); // what Sam saves as shared, Ravi's assistant may read
 * const tools = memoryTools({ appName: 'Acme', filter, store });
 * await tools.call(name, input, { userId: 'ravi' });
 * ```
 */
export type InMemoryStore = ReadyMadeStore;

export interface MemoryStoreOptions {
  /** A snapshot to start from. */
  readonly from?: MemoryStoreSnapshot;
  /** Most facts `recall` returns. Defaults to 20. */
  readonly recallLimit?: number;
  /** The clock, for tests. */
  readonly now?: () => Date;
}

interface Fact {
  userId: string;
  text: string;
  placement: FactToSave['placement'];
  savedAt: string;
  /** Set when a later fact replaced this one: kept, but out of every read. */
  replacedBy?: string;
}

/** Builds an `InMemoryStore`. See its documentation for what it is for and what it is not. */
export function createMemoryStore(options: MemoryStoreOptions = {}): InMemoryStore {
  const recallLimit = checkRecallLimit(options.recallLimit);
  const now = options.now ?? (() => new Date());
  const people = new Map<string, string>();
  const facts: Fact[] = [];
  /** `to` → everyone who shares with `to`. */
  const sharesWith = new Map<string, Set<string>>();

  const ensure = (id: string) => {
    const key = checkId(id, 'A person id');
    if (!people.has(key)) people.set(key, key);
    return key;
  };
  const addShare = (from: string, to: string) => {
    const set = sharesWith.get(to) ?? new Set<string>();
    set.add(from);
    sharesWith.set(to, set);
  };

  if (options.from) {
    const from = options.from;
    if (from.version !== 1) throw new TypeError('Unknown snapshot version.');
    for (const person of from.people) people.set(checkId(person.id, 'A person id'), person.name);
    for (const fact of from.facts) facts.push({ ...fact, userId: ensure(fact.userId) });
    for (const share of from.shares) addShare(ensure(share.from), ensure(share.to));
  }

  /** Everyone `userId` may ask about, by name. */
  const askable = (userId: string): Person[] =>
    [...(sharesWith.get(userId) ?? [])]
      .filter((id) => id !== userId)
      .map((id) => ({ id, name: people.get(id) ?? id }))
      .sort(byName);

  /** A person's facts in use, newest first; facts saved together keep the later one first. */
  const own = (userId: string): OwnFact[] =>
    facts
      .filter((fact) => fact.userId === userId && fact.replacedBy === undefined)
      .reverse()
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
      .map((fact) => ({ text: fact.text, placement: fact.placement, savedAt: fact.savedAt }));

  return {
    addPerson(id, name) {
      people.set(ensure(id), checkId(name, 'A name'));
    },
    share(from, to) {
      const sharer = ensure(from);
      const reader = ensure(to);
      if (sharer === reader) throw new RangeError('A person cannot share with themselves.');
      addShare(sharer, reader);
    },
    stopSharing(from, to) {
      sharesWith.get(checkId(to, 'A person id'))?.delete(checkId(from, 'A person id'));
    },
    forget(userId, text) {
      const key = checkId(userId, 'A person id');
      const before = facts.length;
      for (let at = facts.length - 1; at >= 0; at--) {
        const fact = facts[at] as Fact;
        if (fact.userId === key && sameText(fact.text) === sameText(text)) facts.splice(at, 1);
      }
      return facts.length < before;
    },
    snapshot() {
      return structuredClone({
        version: 1 as const,
        people: [...people].map(([id, name]) => ({ id, name })),
        facts: facts.map((fact) => ({ ...fact })),
        shares: [...sharesWith].flatMap(([to, from]) => [...from].map((f) => ({ from: f, to }))),
      });
    },

    async save({ userId }, toSave): Promise<SaveOutcome[]> {
      const key = ensure(userId);
      const savedAt = now().toISOString();
      const inUse = (text: string) =>
        facts.find(
          (f) =>
            f.userId === key && f.replacedBy === undefined && sameText(f.text) === sameText(text),
        );
      return toSave.map((fact): SaveOutcome => {
        let replaced: string | undefined;
        const old = fact.replaces === undefined ? undefined : inUse(fact.replaces);
        if (old && sameText(old.text) !== sameText(fact.text)) {
          old.replacedBy = fact.text;
          replaced = old.text;
        }
        const kept = inUse(fact.text);
        if (kept) {
          if (fact.placement === 'private') kept.placement = 'private';
          return { status: 'already', placement: kept.placement };
        }
        // A fact set aside earlier and said again comes back as the newest one.
        const aside = facts.findIndex(
          (f) =>
            f.userId === key &&
            f.replacedBy !== undefined &&
            sameText(f.text) === sameText(fact.text),
        );
        if (aside >= 0) facts.splice(aside, 1);
        facts.push({ userId: key, text: fact.text, placement: fact.placement, savedAt });
        return replaced === undefined ? { status: 'stored' } : { status: 'stored', replaced };
      });
    },

    async recall({ userId }, question) {
      return rankForRecall(own(checkId(userId, 'A person id')), question, recallLimit);
    },

    async findPeople({ userId }, names): Promise<PersonLookup[]> {
      const candidates = askable(checkId(userId, 'A person id'));
      return names.map((name) => {
        const person = pickPerson(candidates, name);
        if (!person) return { status: 'not_available' };
        const shared = own(person.id).filter((fact) => fact.placement === 'shared');
        return { status: 'found', ...person, shared: shared.map((fact) => fact.text) };
      });
    },

    async listPeople({ userId }) {
      return askable(checkId(userId, 'A person id'));
    },

    async listMemories({ userId }, placement) {
      return own(checkId(userId, 'A person id')).filter(
        (fact) => !placement || fact.placement === placement,
      );
    },
  };
}
