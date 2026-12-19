import type {
  FactToSave,
  MemoryStore,
  OwnFact,
  Person,
  PersonLookup,
  SaveOutcome,
} from './tools.js';

/**
 * A ready-made store, so the tools work in a minute with no database: people, their facts, and who
 * shares with whom.
 *
 * It keeps everything in memory, and everything is lost when the process exits. It is for trying the
 * tools, for tests and for demos. In production, write the five functions of `MemoryStore` over your
 * own database; this store is one way to write them, and the tools cannot tell the difference.
 *
 * ```ts
 * const store = createMemoryStore();
 * store.addPerson('sam', 'Sam');
 * store.share('sam', 'ravi'); // what Sam saves as shared, Ravi's assistant may read
 * const tools = memoryTools({ appName: 'Acme', filter, store });
 * await tools.call(name, input, { userId: 'ravi' });
 * ```
 */
export interface InMemoryStore extends Required<MemoryStore<StoreContext>> {
  /** Adds someone, or renames them. Unknown ids are also added the first time they are used. */
  addPerson(id: string, name: string): void;
  /**
   * Lets `to` ask about `from`: `to`'s assistant may read the facts `from` saved as shared, never
   * their private ones. One way only; call it twice for both ways.
   */
  share(from: string, to: string): void;
  /** Undoes `share(from, to)`. From then on `from` reads as not available to `to`. */
  stopSharing(from: string, to: string): void;
  /** Deletes one of a person's facts. Returns whether there was such a fact. */
  forget(userId: string, text: string): boolean;
  /** Everything in the store, as plain JSON, to write to a file and pass back as `from` later. */
  snapshot(): MemoryStoreSnapshot;
}

/** The context the store reads: whose assistant is calling. Your own sign-in decides it. */
export interface StoreContext {
  readonly userId: string;
}

/** Everything an `InMemoryStore` holds. */
export interface MemoryStoreSnapshot {
  readonly version: 1;
  readonly people: readonly Person[];
  readonly facts: ReadonlyArray<{
    readonly userId: string;
    readonly text: string;
    readonly placement: FactToSave['placement'];
    readonly savedAt: string;
  }>;
  readonly shares: ReadonlyArray<{ readonly from: string; readonly to: string }>;
}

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
}

const DEFAULT_RECALL_LIMIT = 20;

/** Lowercase, single spaces, no trailing full stop: "Is vegan." and "is  vegan" are one fact. */
const sameText = (text: string) =>
  text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!]+$/, '')
    .toLowerCase();

/** How a name is written by the user: "@Sam", " sam " and "Sam" are one name. */
const sameName = (name: string) => name.trim().replace(/^@/, '').replace(/\s+/g, ' ').toLowerCase();

/** The words of a text worth matching on: three letters or more, lowercase. */
const words = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);

function checkId(id: string, what: string): string {
  if (typeof id !== 'string' || id.trim() === '') {
    throw new TypeError(`${what} must be a non-empty string.`);
  }
  return id.trim();
}

/** Builds an `InMemoryStore`. See its documentation for what it is for and what it is not. */
export function createMemoryStore(options: MemoryStoreOptions = {}): InMemoryStore {
  const recallLimit = options.recallLimit ?? DEFAULT_RECALL_LIMIT;
  if (!Number.isInteger(recallLimit) || recallLimit < 1) {
    throw new RangeError('recallLimit must be a whole number of 1 or more.');
  }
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

  if (options.from) {
    const from = options.from;
    if (from.version !== 1) throw new TypeError('Unknown snapshot version.');
    for (const person of from.people) people.set(checkId(person.id, 'A person id'), person.name);
    for (const fact of from.facts) facts.push({ ...fact, userId: ensure(fact.userId) });
    for (const share of from.shares) {
      const reader = ensure(share.to);
      const set = sharesWith.get(reader) ?? new Set<string>();
      set.add(ensure(share.from));
      sharesWith.set(reader, set);
    }
  }

  /** Everyone `userId` may ask about, by name. */
  const askable = (userId: string): Person[] =>
    [...(sharesWith.get(userId) ?? [])]
      .filter((id) => id !== userId)
      .map((id) => ({ id, name: people.get(id) ?? id }))
      .sort((a, b) => a.name.localeCompare(b.name));

  /** A person's facts, newest first; facts saved together keep the later one first. */
  const own = (userId: string) =>
    facts
      .filter((fact) => fact.userId === userId)
      .reverse()
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt));

  const toOwnFact = (fact: Fact): OwnFact => ({
    text: fact.text,
    placement: fact.placement,
    savedAt: fact.savedAt,
  });

  return {
    addPerson(id, name) {
      const key = ensure(id);
      people.set(key, checkId(name, 'A name'));
    },
    share(from, to) {
      const sharer = ensure(from);
      const reader = ensure(to);
      if (sharer === reader) throw new RangeError('A person cannot share with themselves.');
      const set = sharesWith.get(reader) ?? new Set<string>();
      set.add(sharer);
      sharesWith.set(reader, set);
    },
    stopSharing(from, to) {
      sharesWith.get(checkId(to, 'A person id'))?.delete(checkId(from, 'A person id'));
    },
    forget(userId, text) {
      const key = checkId(userId, 'A person id');
      const index = facts.findIndex((f) => f.userId === key && sameText(f.text) === sameText(text));
      if (index < 0) return false;
      facts.splice(index, 1);
      return true;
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
      return toSave.map((fact) => {
        if (
          facts.some((kept) => kept.userId === key && sameText(kept.text) === sameText(fact.text))
        ) {
          return { status: 'already' };
        }
        facts.push({ userId: key, text: fact.text, placement: fact.placement, savedAt });
        return { status: 'stored' };
      });
    },

    async recall({ userId }, question) {
      // No search index: facts sharing more words with the request come first, then the newest.
      const asked = words(question);
      const overlap = (text: string) => [...words(text)].filter((word) => asked.has(word)).length;
      return own(checkId(userId, 'A person id'))
        .map((fact, order) => ({ fact, order, score: overlap(fact.text) }))
        .sort((a, b) => b.score - a.score || a.order - b.order)
        .slice(0, recallLimit)
        .map(({ fact }) => toOwnFact(fact));
    },

    async findPeople({ userId }, names): Promise<PersonLookup[]> {
      const reader = checkId(userId, 'A person id');
      const candidates = askable(reader);
      return names.map((name) => {
        const wanted = sameName(name);
        const exact = candidates.filter(
          (person) => sameName(person.id) === wanted || sameName(person.name) === wanted,
        );
        // "Sam" finds "Sam Lee" when only one person goes by that first name.
        const matches =
          exact.length > 0
            ? exact
            : candidates.filter((person) => sameName(person.name).split(' ')[0] === wanted);
        const [person] = matches;
        if (matches.length !== 1 || !person) return { status: 'not_available' };
        return {
          status: 'found',
          id: person.id,
          name: person.name,
          shared: own(person.id)
            .filter((fact) => fact.placement === 'shared')
            .map((fact) => fact.text),
        };
      });
    },

    async listPeople({ userId }) {
      return askable(checkId(userId, 'A person id'));
    },

    async listMemories({ userId }, placement) {
      return own(checkId(userId, 'A person id'))
        .filter((fact) => !placement || fact.placement === placement)
        .map(toOwnFact);
    },
  };
}
