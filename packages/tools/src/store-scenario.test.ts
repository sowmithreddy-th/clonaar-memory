import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { answeringRules } from './answering.js';
import { createMemoryStore, memoryTools, type ReadyMadeStore } from './index.js';
import { createSqliteStore } from './sqlite.js';

/** The script in spec/store-scenario.json; the Python tests replay the same one. */
interface Step {
  op: string;
  args?: string[];
  user?: string;
  facts?: Array<{ text: string; placement: 'shared' | 'private' }>;
  names?: string[];
  question?: string;
  placement?: 'shared' | 'private';
  name?: string;
  input?: unknown;
  expect?: unknown;
}
const { steps } = JSON.parse(
  readFileSync(new URL('../spec/store-scenario.json', import.meta.url), 'utf8'),
) as { steps: Step[] };

/** Expected `how_to_answer: {answering_rules_for: name}` stands for the rules for that name. */
function expand(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(expand);
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.answering_rules_for === 'string') {
      return answeringRules(record.answering_rules_for);
    }
    return Object.fromEntries(Object.entries(record).map(([key, item]) => [key, expand(item)]));
  }
  return value;
}

function clock() {
  let t = Date.parse('2026-12-01T00:00:00Z');
  return () => {
    t += 1000;
    return new Date(t);
  };
}

const STORES: Array<[string, () => ReadyMadeStore]> = [
  ['createMemoryStore', () => createMemoryStore({ now: clock() })],
  ['createSqliteStore', () => createSqliteStore({ path: ':memory:', now: clock() })],
];

describe.each(STORES)('the shared store script on %s', (_name, make) => {
  it('gives every expected answer', async () => {
    const store = make();
    const tools = memoryTools({ appName: 'Acme', store });
    for (const [index, step] of steps.entries()) {
      const at = `step ${index + 1} (${step.op})`;
      const user = { userId: step.user ?? '' };
      const [a = '', b = ''] = step.args ?? [];
      let got: unknown;
      switch (step.op) {
        case 'addPerson':
          store.addPerson(a, b);
          continue;
        case 'share':
          store.share(a, b);
          continue;
        case 'stopSharing':
          store.stopSharing(a, b);
          continue;
        case 'forget':
          got = store.forget(a, b);
          break;
        case 'save':
          got = await store.save(user, step.facts ?? []);
          break;
        case 'findPeople':
          got = await store.findPeople(user, step.names ?? []);
          break;
        case 'recall':
          got = await store.recall(user, step.question ?? '');
          break;
        case 'listPeople':
          got = await store.listPeople(user);
          break;
        case 'listMemories':
          got = await store.listMemories(user, step.placement);
          break;
        case 'call':
          got = await tools.call(step.name ?? '', step.input, user);
          break;
        default:
          throw new Error(`${at}: unknown op`);
      }
      expect(got, at).toEqual(expand(step.expect));
    }
  });
});
