import type { Filter, PlacementDecision } from '@clonaar/filter';
import { describe, expect, it } from 'vitest';
import {
  createMemoryStore,
  type MemoryStoreOptions,
  memoryTools,
  type ReadyMadeStore,
} from './index.js';
import { createSqliteStore } from './sqlite.js';

/** Both ready-made stores must behave the same, so every test here runs on each. */
const STORES: Array<[string, (options?: Omit<MemoryStoreOptions, 'from'>) => ReadyMadeStore]> = [
  ['createMemoryStore', (options) => createMemoryStore(options)],
  ['createSqliteStore', (options) => createSqliteStore({ path: ':memory:', ...options })],
];

const ravi = { userId: 'ravi' };

/** A filter that decides by keyword, so tests need no model. */
const filter: Filter = {
  place: async (text) => decide(text),
  placeMany: async (texts) => texts.map(decide),
  relateMany: async (texts) => texts.map(() => 'separate' as const),
  selectRelevant: async (_question, facts, max) => facts.map((_, index) => index).slice(0, max),
};
function decide(text: string): PlacementDecision {
  return {
    placement: /PIN/.test(text)
      ? 'never_store'
      : /loan|interview/i.test(text)
        ? 'private'
        : 'shared',
    reasons: [],
  };
}

/** A clock that moves one second a call. */
function clock() {
  let t = Date.parse('2026-12-01T00:00:00Z');
  return () => {
    t += 1000;
    return new Date(t);
  };
}

describe.each(STORES)('%s', (_name, make) => {
  it('saves each fact once, however it is written', async () => {
    const store = make();
    const outcomes = await store.save(ravi, [
      { text: 'Is vegetarian.', placement: 'shared' },
      { text: 'is  vegetarian', placement: 'shared' },
    ]);
    expect(outcomes).toEqual([{ status: 'stored' }, { status: 'already', placement: 'shared' }]);
    expect(await store.listMemories(ravi, undefined)).toHaveLength(1);
  });

  it('recalls facts that share words with the request first, then the newest', async () => {
    const store = make({ now: clock() });
    await store.save(ravi, [{ text: 'Is vegetarian', placement: 'shared' }]);
    await store.save(ravi, [{ text: 'Plays tennis on Sundays', placement: 'private' }]);
    await store.save(ravi, [{ text: 'Lives in Denver', placement: 'shared' }]);
    const recalled = await store.recall(ravi, 'A tennis partner for Sunday?');
    expect(recalled.map((f) => f.text)).toEqual([
      'Plays tennis on Sundays',
      'Lives in Denver',
      'Is vegetarian',
    ]);
  });

  it('caps recall at recallLimit', async () => {
    const store = make({ recallLimit: 2 });
    await store.save(
      ravi,
      ['a1', 'a2', 'a3'].map((text) => ({ text, placement: 'shared' })),
    );
    expect(await store.recall(ravi, 'anything')).toHaveLength(2);
  });

  it('gives only the shared facts of people who share with the user, never private ones', async () => {
    const store = make();
    store.addPerson('sam', 'Sam Lee');
    await store.save({ userId: 'sam' }, [
      { text: "Can't handle spicy food", placement: 'shared' },
      { text: 'Is paying off a student loan', placement: 'private' },
    ]);
    expect(await store.findPeople(ravi, ['Sam'])).toEqual([{ status: 'not_available' }]);
    store.share('sam', 'ravi');
    expect(await store.findPeople(ravi, ['@sam', 'Sam Lee', 'sam'])).toEqual(
      Array(3).fill({
        status: 'found',
        id: 'sam',
        name: 'Sam Lee',
        shared: ["Can't handle spicy food"],
      }),
    );
    // One way only.
    expect(await store.findPeople({ userId: 'sam' }, ['ravi'])).toEqual([
      { status: 'not_available' },
    ]);
    store.stopSharing('sam', 'ravi');
    expect(await store.findPeople(ravi, ['Sam'])).toEqual([{ status: 'not_available' }]);
  });

  it('reads the same for unknown, ambiguous and the user themselves', async () => {
    const store = make();
    store.addPerson('sam1', 'Sam Lee');
    store.addPerson('sam2', 'Sam Park');
    store.addPerson('ravi', 'Ravi');
    store.share('sam1', 'ravi');
    store.share('sam2', 'ravi');
    expect(await store.findPeople(ravi, ['Sam', 'Nobody', 'Ravi', 'Sam Park'])).toEqual([
      { status: 'not_available' },
      { status: 'not_available' },
      { status: 'not_available' },
      { status: 'found', id: 'sam2', name: 'Sam Park', shared: [] },
    ]);
  });

  it('lists the people the user may ask about, and their own memories by placement', async () => {
    const store = make({ now: clock() });
    store.addPerson('lena', 'Lena');
    store.addPerson('arun', 'Arun');
    store.share('lena', 'ravi');
    store.share('arun', 'ravi');
    store.share('ravi', 'lena');
    expect(await store.listPeople(ravi)).toEqual([
      { id: 'arun', name: 'Arun' },
      { id: 'lena', name: 'Lena' },
    ]);
    await store.save(ravi, [{ text: 'Is vegetarian', placement: 'shared' }]);
    await store.save(ravi, [{ text: 'Is interviewing', placement: 'private' }]);
    expect((await store.listMemories(ravi, undefined)).map((f) => f.text)).toEqual([
      'Is interviewing',
      'Is vegetarian',
    ]);
    expect((await store.listMemories(ravi, 'shared')).map((f) => f.text)).toEqual([
      'Is vegetarian',
    ]);
  });

  it('forgets a fact, and comes back the same from a snapshot', async () => {
    const store = make();
    store.addPerson('sam', 'Sam');
    store.share('sam', 'ravi');
    await store.save({ userId: 'sam' }, [
      { text: 'Supports Arsenal', placement: 'shared' },
      { text: 'Hates mornings', placement: 'shared' },
    ]);
    expect(store.forget('sam', 'hates mornings.')).toBe(true);
    expect(store.forget('sam', 'never said')).toBe(false);
    const again = createMemoryStore({ from: JSON.parse(JSON.stringify(store.snapshot())) });
    expect(await again.findPeople(ravi, ['Sam'])).toEqual([
      { status: 'found', id: 'sam', name: 'Sam', shared: ['Supports Arsenal'] },
    ]);
  });

  it('refuses bad ids and options', () => {
    const store = make();
    expect(() => store.share('sam', 'sam')).toThrow(RangeError);
    expect(() => store.addPerson(' ', 'X')).toThrow(TypeError);
    expect(() => make({ recallLimit: 0 })).toThrow(RangeError);
  });

  it('works under the tools: a never_store fact is not kept, a private one is never asked about', async () => {
    const store = make();
    store.addPerson('sam', 'Sam');
    store.share('sam', 'ravi');
    const tools = memoryTools({ appName: 'Acme', filter, store });
    expect(tools.definitions.map((tool) => tool.name)).toEqual([
      'save_memories',
      'recall_my_memories',
      'ask_about_people',
      'list_people',
      'list_my_memories',
    ]);
    const saved = await tools.call(
      'save_memories',
      {
        statements: ["Can't handle spicy food", 'Is paying off a student loan', 'Bank PIN is 4821'],
      },
      { userId: 'sam' },
    );
    expect(saved.value).toMatchObject({
      results: [
        { saved: true, placement: 'shared' },
        { saved: true, placement: 'private' },
        { saved: false },
      ],
    });
    const asked = await tools.call(
      'ask_about_people',
      { people: ['Sam', 'Lena'], question: 'Dinner on Saturday?' },
      ravi,
    );
    expect(asked.value).toMatchObject({
      people: [
        { person: 'Sam', id: 'sam', name: 'Sam', shared: ["Can't handle spicy food"] },
        { person: 'Lena', available: false },
      ],
    });
  });
});
