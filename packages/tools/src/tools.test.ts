import type { Filter, PlacementDecision } from '@clonaar/filter';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { describe, expect, it } from 'vitest';
import { aiSdkTools } from './ai-sdk.js';
import { createMemoryStore, type MemoryStore, memoryTools, type PersonLookup } from './index.js';
import { serveMemoryTools } from './mcp.js';
import { createSqliteStore } from './sqlite.js';

interface Ctx {
  readonly userId: string;
}

/** A filter that decides by keyword, so tests need no model. */
function fakeFilter(relevant?: (question: string, fact: string) => boolean | undefined): Filter {
  const decide = (text: string): PlacementDecision => ({
    placement: /PIN/.test(text) ? 'never_store' : /interview/i.test(text) ? 'private' : 'shared',
    reasons: [],
  });
  return {
    place: async (text) => decide(text),
    placeMany: async (texts) => texts.map(decide),
    // "Moved to X" updates an earlier "Lives in Y"; the same words again are the same fact.
    relateMany: async (texts, earlier) =>
      texts.map((text) => {
        const same = earlier.findIndex((e) => e.toLowerCase() === text.toLowerCase());
        if (same >= 0) return { relation: 'same', earlier: same };
        const home = earlier.findIndex((e) => /^Lives in/.test(e));
        if (/^Moved to/.test(text) && home >= 0) return { relation: 'updates', earlier: home };
        return { relation: 'separate' };
      }),
    selectRelevant: async (question, facts, max) => {
      const picked: number[] = [];
      for (const [index, fact] of facts.entries()) {
        const verdict = relevant ? relevant(question, fact) : true;
        if (verdict === undefined) return undefined;
        if (verdict) picked.push(index);
      }
      return picked.slice(0, max);
    },
  };
}

function memoryStore() {
  const saved: Array<{ userId: string; text: string; placement: string }> = [];
  const people: Record<string, PersonLookup> = {
    sam: {
      status: 'found',
      id: 'sam',
      name: 'Sam',
      shared: ["Can't handle spicy food", 'Supports Arsenal'],
    },
    lena: { status: 'unchecked', name: 'Lena' },
  };
  const store: MemoryStore<Ctx> = {
    async save({ userId }, facts) {
      return facts.map((fact) => {
        if (saved.some((row) => row.userId === userId && row.text === fact.text)) {
          return { status: 'already' as const };
        }
        saved.push({ userId, ...fact });
        return { status: 'stored' as const };
      });
    },
    async recall({ userId }) {
      return saved
        .filter((row) => row.userId === userId)
        .map((row) => ({ text: row.text, placement: row.placement as 'shared' | 'private' }));
    },
    async findPeople(_context, names) {
      return names.map(
        (name) => people[name.toLowerCase()] ?? { status: 'not_available' as const },
      );
    },
  };
  return { store, saved };
}

describe('memoryTools', () => {
  it('offers only the tools the store implements, and names them in the instructions', () => {
    const tools = memoryTools<Ctx>({ appName: 'Acme', store: { recall: async () => [] } });
    expect(tools.definitions.map((tool) => tool.name)).toEqual(['recall_my_memories']);
    expect(tools.instructions).toContain('recall_my_memories');
    expect(tools.instructions).not.toContain('ask_about_people');
    expect(tools.instructions).toContain('Acme');
  });

  it('never names Clonaar in what the assistant reads', () => {
    const tools = memoryTools<Ctx>({ appName: 'Acme', store: memoryStore().store });
    const read = [tools.instructions, ...tools.definitions.map((tool) => tool.description)].join(
      '\n',
    );
    expect(read).not.toMatch(/clonaar/i);
    expect(read).not.toMatch(/server/i);
  });

  it('runs every fact through the filter and never stores a never_store one', async () => {
    const { store, saved } = memoryStore();
    const tools = memoryTools({ appName: 'Acme', store, filter: fakeFilter() });
    const result = await tools.call(
      'save_memories',
      { statements: ['Loves thriller movies', 'Bank PIN is 4821', 'Is interviewing at Stripe'] },
      { userId: 'me' },
    );
    expect(result.isError).toBe(false);
    expect(result.value.results).toEqual([
      { statement: 'Loves thriller movies', saved: true, placement: 'shared' },
      { statement: 'Bank PIN is 4821', saved: false, reason: 'must not be stored' },
      { statement: 'Is interviewing at Stripe', saved: true, placement: 'private' },
    ]);
    expect(saved.map((row) => row.text)).not.toContain('Bank PIN is 4821');
  });

  it('keeps every fact private when there is no filter', async () => {
    const { store, saved } = memoryStore();
    const tools = memoryTools({ appName: 'Acme', store });
    await tools.call('save_memories', { statements: ['Loves thriller movies'] }, { userId: 'me' });
    expect(saved[0]?.placement).toBe('private');
  });

  it('says when a fact was already saved', async () => {
    const { store } = memoryStore();
    const tools = memoryTools({ appName: 'Acme', store, filter: fakeFilter() });
    await tools.call('save_memories', { statements: ['Is vegetarian'] }, { userId: 'me' });
    const again = await tools.call(
      'save_memories',
      { statements: ['Is vegetarian'] },
      { userId: 'me' },
    );
    expect(again.value.results).toEqual([
      { statement: 'Is vegetarian', saved: true, placement: 'shared', alreadySaved: true },
    ]);
  });

  for (const [kind, make] of [
    ['in memory', () => createMemoryStore()],
    ['SQLite', () => createSqliteStore({ path: ':memory:' })],
  ] as const) {
    it(`sets a changed fact's earlier version aside (${kind} store)`, async () => {
      const store = make();
      const tools = memoryTools({ appName: 'Acme', store, filter: fakeFilter() });
      await tools.call(
        'save_memories',
        { statements: ['Lives in Chicago', 'Loves jazz'] },
        { userId: 'sam' },
      );
      const moved = await tools.call(
        'save_memories',
        { statements: ['Moved to Denver', 'Loves jazz'] },
        { userId: 'sam' },
      );
      expect(moved.value).toEqual({
        results: [
          {
            statement: 'Moved to Denver',
            saved: true,
            placement: 'shared',
            replaced: 'Lives in Chicago',
          },
          { statement: 'Loves jazz', saved: true, placement: 'shared', alreadySaved: true },
        ],
      });
      expect((await store.listMemories({ userId: 'sam' })).map((fact) => fact.text).sort()).toEqual(
        ['Loves jazz', 'Moved to Denver'],
      );
    });
  }

  it('never loses a stricter verdict when a fact is said again in other words', async () => {
    const store = createMemoryStore();
    const filter: Filter = {
      ...fakeFilter(),
      placeMany: async (texts) =>
        texts.map((text) => ({
          placement: /quietly|bank/.test(text) ? 'private' : 'shared',
          reasons: [],
        })),
      relateMany: async (texts) =>
        texts.map((text) =>
          /job/.test(text) || /money/.test(text)
            ? { relation: 'same', earlier: 0 }
            : { relation: 'separate' },
        ),
    };
    const tools = memoryTools({ appName: 'Acme', store, filter });
    const sam = { userId: 'sam' };
    await tools.call('save_memories', { statements: ['Is looking for a new job'] }, sam);
    const stricter = await tools.call(
      'save_memories',
      { statements: ['Is quietly job hunting'] },
      sam,
    );
    expect(stricter.value).toEqual({
      results: [
        {
          statement: 'Is quietly job hunting',
          saved: true,
          placement: 'private',
          replaced: 'Is looking for a new job',
        },
      ],
    });
    expect(await store.listMemories(sam)).toMatchObject([
      { text: 'Is quietly job hunting', placement: 'private' },
    ]);
    // The other way round, the kept fact stays private and the result says so.
    await tools.call('save_memories', { statements: ['Has bank trouble'] }, { userId: 'ana' });
    const looser = await tools.call(
      'save_memories',
      { statements: ['Has money worries'] },
      { userId: 'ana' },
    );
    expect(looser.value).toEqual({
      results: [
        { statement: 'Has money worries', saved: true, placement: 'private', alreadySaved: true },
      ],
    });
  });

  it('saves as before when the comparison fails', async () => {
    const store = createMemoryStore();
    const filter: Filter = {
      ...fakeFilter(),
      relateMany: async () => {
        throw new Error('model down');
      },
    };
    const tools = memoryTools({ appName: 'Acme', store, filter });
    await tools.call('save_memories', { statements: ['Lives in Chicago'] }, { userId: 'sam' });
    await tools.call('save_memories', { statements: ['Moved to Denver'] }, { userId: 'sam' });
    expect((await store.listMemories({ userId: 'sam' })).length).toBe(2);
  });

  it('answers each person with only the facts that bear on the question, and the answering rules', async () => {
    const { store } = memoryStore();
    const filter = fakeFilter(
      (question, fact) => !/arsenal/i.test(fact) || /football/i.test(question),
    );
    const tools = memoryTools({ appName: 'Acme', store, filter });
    const result = await tools.call(
      'ask_about_people',
      { people: ['Sam', 'nobody', 'Lena'], question: 'Thai or Italian on Saturday?' },
      { userId: 'me' },
    );
    const [sam, nobody, lena] = result.value.people as Array<Record<string, unknown>>;
    expect(sam?.shared).toEqual(["Can't handle spicy food"]);
    expect(String(sam?.how_to_answer)).toContain('Answer from what Sam shared');
    expect(nobody).toEqual({ person: 'nobody', available: false });
    expect(String(lena?.could_not_check)).toContain('could not check what Lena shared');
  });

  it('sends nothing about a person when the relevance check fails', async () => {
    const { store } = memoryStore();
    const tools = memoryTools({ appName: 'Acme', store, filter: fakeFilter(() => undefined) });
    const result = await tools.call(
      'ask_about_people',
      { people: ['Sam'], question: 'gift ideas' },
      { userId: 'me' },
    );
    const [sam] = result.value.people as Array<Record<string, unknown>>;
    expect(sam?.shared).toBeUndefined();
    expect(sam?.could_not_check).toBeDefined();
  });

  it('refuses input outside the schema before the store sees it', async () => {
    const { store, saved } = memoryStore();
    const tools = memoryTools({ appName: 'Acme', store });
    const cases: unknown[] = [
      {},
      { statements: [] },
      { statements: ['  '] },
      { statements: ['ok'], extra: 1 },
      { statements: 'Is vegetarian' },
    ];
    for (const input of cases) {
      const result = await tools.call('save_memories', input, { userId: 'me' });
      expect(result).toMatchObject({ isError: true, value: { error: 'invalid_input' } });
    }
    const tooMany = await tools.call(
      'ask_about_people',
      { people: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], question: 'dinner' },
      { userId: 'me' },
    );
    expect(tooMany.isError).toBe(true);
    expect(saved).toHaveLength(0);
  });

  it('turns a store failure into an error result, never a throw', async () => {
    const tools = memoryTools<Ctx>({
      appName: 'Acme',
      store: {
        recall: async () => {
          throw new Error('database down');
        },
      },
    });
    const original = console.error;
    console.error = () => {};
    try {
      const result = await tools.call(
        'recall_my_memories',
        { question: 'dinner' },
        { userId: 'me' },
      );
      expect(result).toEqual({
        isError: true,
        value: { error: 'internal', detail: 'Something went wrong.' },
      });
    } finally {
      console.error = original;
    }
  });

  it('describes the same tools for every provider', () => {
    const tools = memoryTools({ appName: 'Acme', store: memoryStore().store });
    const names = tools.definitions.map((tool) => tool.name);
    expect(tools.anthropic().map((tool) => tool.name)).toEqual(names);
    expect(tools.openai().map((tool) => tool.function.name)).toEqual(names);
    expect(tools.openaiResponses().map((tool) => tool.name)).toEqual(names);
    expect(Object.keys(aiSdkTools(tools, { userId: 'me' }))).toEqual(names);
  });

  it('refuses limits that are not positive whole numbers', () => {
    const { store } = memoryStore();
    expect(() => memoryTools({ appName: 'Acme', store, maxPeople: 0 })).toThrow('maxPeople');
    expect(() => memoryTools({ appName: 'Acme', store, maxFacts: -1 })).toThrow('maxFacts');
  });

  it('tells the AI SDK a call failed by throwing, so the model sees a tool error', async () => {
    const tools = memoryTools({ appName: 'Acme', store: memoryStore().store });
    const recall = aiSdkTools(tools, { userId: 'me' }).recall_my_memories;
    const run = recall?.execute as (input: unknown, options: unknown) => Promise<unknown>;
    await expect(run({}, { toolCallId: '1', messages: [] })).rejects.toThrow('invalid_input');
  });
});

describe('serveMemoryTools', () => {
  it('lists and runs the tools for an MCP client', async () => {
    const { store } = memoryStore();
    const tools = memoryTools({ appName: 'Acme', store, filter: fakeFilter() });
    const server = new Server(
      { name: 'acme-memory', version: '1.0.0' },
      { capabilities: { tools: {} }, instructions: tools.instructions },
    );
    serveMemoryTools(server, tools, { userId: 'me' });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    const client = new Client({ name: 'test', version: '1.0.0' });
    await client.connect(clientSide);

    expect(client.getInstructions()).toBe(tools.instructions);
    const listed = await client.listTools();
    expect(listed.tools.map((tool) => tool.name)).toEqual(
      tools.definitions.map((tool) => tool.name),
    );
    expect(
      listed.tools.find((tool) => tool.name === 'ask_about_people')?.annotations?.readOnlyHint,
    ).toBe(true);

    const saved = await client.callTool({
      name: 'save_memories',
      arguments: { statements: ['Is vegetarian'] },
    });
    expect(saved.isError).toBeFalsy();
    expect(saved.structuredContent).toEqual({
      results: [{ statement: 'Is vegetarian', saved: true, placement: 'shared' }],
    });
    const bad = await client.callTool({ name: 'save_memories', arguments: {} });
    expect(bad.isError).toBe(true);
    await client.close();
  });
});
