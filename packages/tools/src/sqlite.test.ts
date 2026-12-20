import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { createSqliteStore } from './sqlite.js';

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});
function file() {
  const folder = mkdtempSync(join(tmpdir(), 'clonaar-tools-'));
  folders.push(folder);
  return join(folder, 'memories.db');
}

describe('createSqliteStore on a file', () => {
  it('keeps people, facts and shares across a restart', async () => {
    const path = file();
    const first = createSqliteStore({ path });
    first.addPerson('sam', 'Sam');
    first.share('sam', 'ravi');
    await first.save({ userId: 'sam' }, [
      { text: "Can't handle spicy food", placement: 'shared' },
      { text: 'Is paying off a student loan', placement: 'private' },
    ]);
    const before = first.snapshot();
    first.close();

    const again = createSqliteStore({ path });
    expect(again.snapshot()).toEqual(before);
    expect(await again.findPeople({ userId: 'ravi' }, ['Sam'])).toEqual([
      { status: 'found', id: 'sam', name: 'Sam', shared: ["Can't handle spicy food"] },
    ]);
    expect(
      await again.save({ userId: 'sam' }, [
        { text: "can't handle spicy food.", placement: 'shared' },
      ]),
    ).toEqual([{ status: 'already', placement: 'shared' }]);
    again.close();
  });

  it('opens a file made by an earlier version and keeps its facts', async () => {
    const path = file();
    const old = new DatabaseSync(path);
    old.exec(`
      CREATE TABLE people (id TEXT PRIMARY KEY, name TEXT NOT NULL) STRICT;
      CREATE TABLE facts (
        seq INTEGER PRIMARY KEY, user_id TEXT NOT NULL REFERENCES people (id),
        text TEXT NOT NULL, text_key TEXT NOT NULL,
        placement TEXT NOT NULL CHECK (placement IN ('shared', 'private')),
        saved_at TEXT NOT NULL, UNIQUE (user_id, text_key)
      ) STRICT;
      CREATE TABLE shares (
        from_id TEXT NOT NULL REFERENCES people (id), to_id TEXT NOT NULL REFERENCES people (id),
        PRIMARY KEY (to_id, from_id), CHECK (from_id <> to_id)
      ) STRICT, WITHOUT ROWID;
      INSERT INTO people VALUES ('sam', 'Sam');
      INSERT INTO facts (user_id, text, text_key, placement, saved_at)
        VALUES ('sam', 'Lives in Chicago', 'lives in chicago', 'shared', '2026-12-01T00:00:00.000Z');
      PRAGMA user_version = 1;
    `);
    old.close();
    const store = createSqliteStore({ path });
    expect(
      await store.save({ userId: 'sam' }, [
        { text: 'Moved to Denver', placement: 'shared', replaces: 'Lives in Chicago' },
      ]),
    ).toEqual([{ status: 'stored', replaced: 'Lives in Chicago' }]);
    expect(store.snapshot().facts).toMatchObject([
      { text: 'Lives in Chicago', replacedBy: 'Moved to Denver' },
      { text: 'Moved to Denver' },
    ]);
    store.close();
  });

  it('refuses a file made by a newer version, and leaves it alone', () => {
    const path = file();
    const db = new DatabaseSync(path);
    db.exec('PRAGMA user_version = 99');
    db.close();
    expect(() => createSqliteStore({ path })).toThrow(/newer version/);
    const check = new DatabaseSync(path);
    expect(check.prepare('PRAGMA user_version').get()).toEqual({ user_version: 99 });
    check.close();
  });

  it('writes a save all at once or not at all', async () => {
    const store = createSqliteStore({ path: file() });
    const bad = [
      { text: 'Supports Arsenal', placement: 'shared' as const },
      { text: 'Bad row', placement: 'public' as unknown as 'shared' },
    ];
    await expect(store.save({ userId: 'sam' }, bad)).rejects.toThrow();
    expect(await store.listMemories({ userId: 'sam' }, undefined)).toEqual([]);
    store.close();
  });

  it('needs a path', () => {
    expect(() => createSqliteStore({ path: '' })).toThrow(TypeError);
  });
});
