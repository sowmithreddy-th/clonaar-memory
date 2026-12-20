import { DatabaseSync } from 'node:sqlite';
import type { ReadyMadeStore } from './memory-store.js';
import {
  byName,
  checkId,
  checkRecallLimit,
  type MemoryStoreSnapshot,
  pickPerson,
  rankForRecall,
  sameText,
} from './store-rules.js';
import type { FactToSave, OwnFact, Person, PersonLookup, SaveOutcome } from './tools.js';

/**
 * A ready-made store that keeps everything in one SQLite file: people, their facts, and who shares
 * with whom. It survives restarts, needs nothing installed (it uses `node:sqlite`, built into Node 22.13
 * and later), and behaves exactly like `createMemoryStore`.
 *
 * It suits an app on one server, a prototype that should remember, a desktop or local tool. It reads
 * and writes on the calling thread, which is quick for one person's facts but not built for heavy
 * traffic; when you outgrow it, write the five functions of `MemoryStore` over your own database. Its
 * code is short and is meant to be read as an example of exactly that.
 *
 * Node 22 prints an "experimental" warning when it loads SQLite; that is Node's notice about the
 * module, not about this store.
 *
 * ```ts
 * import { createSqliteStore } from '@clonaar/tools/sqlite';
 *
 * const store = createSqliteStore({ path: 'memories.db' });
 * store.addPerson('sam', 'Sam');
 * store.share('sam', 'ravi');
 * const tools = memoryTools({ appName: 'Acme', filter, store });
 * ```
 */
export interface SqliteStore extends ReadyMadeStore {
  /** Closes the file. The store cannot be used afterwards. */
  close(): void;
}

export interface SqliteStoreOptions {
  /** The database file, created if missing. `':memory:'` keeps it in memory, for tests. */
  readonly path: string;
  /** Most facts `recall` returns. Defaults to 20. */
  readonly recallLimit?: number;
  /** The clock, for tests. */
  readonly now?: () => Date;
}

const SCHEMA_VERSION = 2;

const SCHEMA = `
  CREATE TABLE people (
    id   TEXT PRIMARY KEY,
    name TEXT NOT NULL
  ) STRICT;

  CREATE TABLE facts (
    seq       INTEGER PRIMARY KEY,
    user_id   TEXT NOT NULL REFERENCES people (id),
    text      TEXT NOT NULL,
    text_key  TEXT NOT NULL,
    placement TEXT NOT NULL CHECK (placement IN ('shared', 'private')),
    saved_at  TEXT NOT NULL,
    -- Set when a later fact replaced this one: kept, but out of every read.
    replaced_by TEXT,
    UNIQUE (user_id, text_key)
  ) STRICT;

  CREATE INDEX facts_newest ON facts (user_id, saved_at DESC, seq DESC);

  -- One row per one-way share: to_id may ask about from_id.
  CREATE TABLE shares (
    from_id TEXT NOT NULL REFERENCES people (id),
    to_id   TEXT NOT NULL REFERENCES people (id),
    PRIMARY KEY (to_id, from_id),
    CHECK (from_id <> to_id)
  ) STRICT, WITHOUT ROWID;
`;

interface FactRow {
  text: string;
  placement: FactToSave['placement'];
  saved_at: string;
  replaced_by: string | null;
}

/** Each step brings a file one schema version forward. */
const UPGRADES: Record<number, string> = {
  1: 'ALTER TABLE facts ADD COLUMN replaced_by TEXT;',
};

/** Opens (or creates) a `SqliteStore`. See its documentation for what it is for. */
export function createSqliteStore(options: SqliteStoreOptions): SqliteStore {
  const recallLimit = checkRecallLimit(options.recallLimit);
  const now = options.now ?? (() => new Date());
  if (typeof options.path !== 'string' || options.path === '') {
    throw new TypeError('path must name a database file, or be ":memory:".');
  }

  const db = new DatabaseSync(options.path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (options.path !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');

  const { user_version: version } = db.prepare('PRAGMA user_version').get() as {
    user_version: number;
  };
  if (version === 0) {
    transaction(() => {
      db.exec(SCHEMA);
      db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    });
  } else if (version < SCHEMA_VERSION) {
    transaction(() => {
      for (let from = version; from < SCHEMA_VERSION; from++) db.exec(UPGRADES[from] as string);
      db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    });
  } else if (version !== SCHEMA_VERSION) {
    db.close();
    throw new Error(
      `${options.path} was made by a newer version of @clonaar/tools (schema ${version}); upgrade to open it.`,
    );
  }

  function transaction<T>(work: () => T): T {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  const sql = {
    ensure: db.prepare('INSERT INTO people (id, name) VALUES (?, ?) ON CONFLICT DO NOTHING'),
    name: db.prepare(
      'INSERT INTO people (id, name) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name',
    ),
    share: db.prepare('INSERT INTO shares (from_id, to_id) VALUES (?, ?) ON CONFLICT DO NOTHING'),
    stopSharing: db.prepare('DELETE FROM shares WHERE from_id = ? AND to_id = ?'),
    askable: db.prepare(
      'SELECT p.id, p.name FROM shares s JOIN people p ON p.id = s.from_id WHERE s.to_id = ?',
    ),
    save: db.prepare(
      'INSERT INTO facts (user_id, text, text_key, placement, saved_at) VALUES (?, ?, ?, ?, ?)',
    ),
    inUse: db.prepare(
      'SELECT placement FROM facts WHERE user_id = ? AND text_key = ? AND replaced_by IS NULL',
    ),
    makePrivate: db.prepare(
      "UPDATE facts SET placement = 'private' WHERE user_id = ? AND text_key = ? AND replaced_by IS NULL",
    ),
    setAside: db.prepare(
      'UPDATE facts SET replaced_by = ? WHERE user_id = ? AND text_key = ? AND replaced_by IS NULL',
    ),
    dropSetAside: db.prepare(
      'DELETE FROM facts WHERE user_id = ? AND text_key = ? AND replaced_by IS NOT NULL',
    ),
    own: db.prepare(
      'SELECT text, placement, saved_at FROM facts WHERE user_id = ? AND replaced_by IS NULL ORDER BY saved_at DESC, seq DESC',
    ),
    forget: db.prepare('DELETE FROM facts WHERE user_id = ? AND text_key = ?'),
    allPeople: db.prepare('SELECT id, name FROM people ORDER BY rowid'),
    allFacts: db.prepare(
      'SELECT user_id, text, placement, saved_at, replaced_by FROM facts ORDER BY seq',
    ),
    allShares: db.prepare('SELECT from_id, to_id FROM shares'),
  };

  const ensure = (id: string) => {
    const key = checkId(id, 'A person id');
    sql.ensure.run(key, key);
    return key;
  };

  const askable = (userId: string): Person[] =>
    (sql.askable.all(userId) as unknown as Person[])
      .map((person) => ({ id: person.id, name: person.name }))
      .sort(byName);

  const own = (userId: string): OwnFact[] =>
    (sql.own.all(userId) as unknown as FactRow[]).map((row) => ({
      text: row.text,
      placement: row.placement,
      savedAt: row.saved_at,
    }));

  return {
    addPerson(id, name) {
      sql.name.run(checkId(id, 'A person id'), checkId(name, 'A name'));
    },
    share(from, to) {
      const sharer = checkId(from, 'A person id');
      const reader = checkId(to, 'A person id');
      if (sharer === reader) throw new RangeError('A person cannot share with themselves.');
      transaction(() => {
        ensure(sharer);
        ensure(reader);
        sql.share.run(sharer, reader);
      });
    },
    stopSharing(from, to) {
      sql.stopSharing.run(checkId(from, 'A person id'), checkId(to, 'A person id'));
    },
    forget(userId, text) {
      return Number(sql.forget.run(checkId(userId, 'A person id'), sameText(text)).changes) > 0;
    },
    snapshot(): MemoryStoreSnapshot {
      return {
        version: 1,
        people: (sql.allPeople.all() as unknown as Person[]).map((p) => ({
          id: p.id,
          name: p.name,
        })),
        facts: (sql.allFacts.all() as unknown as Array<FactRow & { user_id: string }>).map(
          (row) => ({
            userId: row.user_id,
            text: row.text,
            placement: row.placement,
            savedAt: row.saved_at,
            ...(row.replaced_by === null ? {} : { replacedBy: row.replaced_by }),
          }),
        ),
        shares: (sql.allShares.all() as unknown as Array<{ from_id: string; to_id: string }>).map(
          (row) => ({ from: row.from_id, to: row.to_id }),
        ),
      };
    },
    close() {
      db.close();
    },

    async save({ userId }, toSave): Promise<SaveOutcome[]> {
      const savedAt = now().toISOString();
      return transaction(() => {
        const key = ensure(userId);
        return toSave.map((fact): SaveOutcome => {
          const textKey = sameText(fact.text);
          const setAside =
            fact.replaces === undefined || sameText(fact.replaces) === textKey
              ? 0
              : Number(sql.setAside.run(fact.text, key, sameText(fact.replaces)).changes);
          const kept = sql.inUse.get(key, textKey) as
            | { placement: FactRow['placement'] }
            | undefined;
          if (kept) {
            if (fact.placement === 'private') sql.makePrivate.run(key, textKey);
            return {
              status: 'already',
              placement: fact.placement === 'private' ? 'private' : kept.placement,
            };
          }
          // A fact set aside earlier and said again comes back as the newest one.
          sql.dropSetAside.run(key, textKey);
          sql.save.run(key, fact.text, textKey, fact.placement, savedAt);
          return setAside > 0
            ? { status: 'stored', replaced: fact.replaces as string }
            : { status: 'stored' };
        });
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

export type { MemoryStoreSnapshot, StoreContext } from './store-rules.js';
