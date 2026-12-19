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
    ).toEqual([{ status: 'already' }]);
    again.close();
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
