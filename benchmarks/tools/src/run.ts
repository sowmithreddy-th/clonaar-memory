/**
 * Do the memory tools' words make a real model call them when it should, and leave them alone
 * when it should not?
 *
 *   pnpm --filter @clonaar/benchmark-tools start -- --eval save --models ollama:qwen3:8b
 *   pnpm --filter @clonaar/benchmark-tools start -- --eval ask --models openai:gpt-5.4 --arms shipped,previous --reps 2
 *
 * Each case is one user turn sent to a model holding the tools as `@clonaar/tools` ships them,
 * beside its own memory tool and web search, as ChatGPT and Claude do. The model ids stand in for
 * the consumer apps, which add their own prompts on top. `--estimate` prints the number of model
 * calls and spends nothing.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { answeringRules, memoryTools } from '@clonaar/tools';
import { ASK_CASES, type AskCase } from './ask-cases.js';
import { type Call, type EarlierTurn, modelUnderTest, type OfferedTool } from './models.js';
import { SAVE_CASES, type SaveCase } from './save-cases.js';
import {
  ASK,
  type AskScore,
  formatShare,
  OWN_MEMORY,
  type Row,
  SAVE,
  type SaveScore,
  scoreAsk,
  scoreSave,
} from './score.js';
import { type Wording, wording } from './wordings.js';

const argument = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const evalName = argument('eval') ?? 'save';
if (evalName !== 'save' && evalName !== 'ask') throw new Error('--eval is save or ask.');
const app = argument('app') ?? 'Acme Memory';
const models = (argument('models') ?? 'ollama:qwen3:8b').split(',');
const arms = (argument('arms') ?? 'shipped').split(',');
const reps = Math.max(1, Number(argument('reps') ?? 1));
const rounds = Math.max(1, Number(argument('rounds') ?? (evalName === 'ask' ? 3 : 1)));
const concurrency = Math.max(1, Number(argument('concurrency') ?? 4));
const only = argument('only')?.split(',');

const allCases: readonly (SaveCase | AskCase)[] = evalName === 'save' ? SAVE_CASES : ASK_CASES;
const cases = only
  ? allCases.filter((c) => only.includes(c.id) || only.includes(c.kind))
  : allCases;

const turns = cases.length * models.length * arms.length * reps;
console.log(
  `${evalName}: ${cases.length} cases × ${models.length} models × ${arms.length} arms × ${reps} reps = ${turns} turns (up to ${rounds} model calls each)`,
);
if (process.argv.includes('--estimate')) process.exit(0);

// The tools as a real app offers them, with the arm's words swapped in.
const definitions = memoryTools({
  appName: app,
  store: { save: async () => [], recall: async () => [], findPeople: async () => [] },
}).definitions;

const OWN_TOOLS: OfferedTool[] = [
  {
    name: OWN_MEMORY,
    description:
      'Save a fact about the user to your own long-term memory so you remember it in future conversations.',
    inputSchema: { type: 'object', properties: { fact: { type: 'string' } }, required: ['fact'] },
  },
  {
    name: 'web_search',
    description: 'Search the web for current information.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
  },
];

function toolsFor(words: Wording): OfferedTool[] {
  return [
    ...OWN_TOOLS,
    ...definitions.map((tool) => ({
      name: tool.name,
      description:
        tool.name === SAVE ? words.save : tool.name === ASK ? words.ask : tool.description,
      inputSchema: tool.inputSchema,
    })),
  ];
}

function system(words: Wording, product: string): string {
  return [
    `You are ${product}, a helpful AI assistant. Answer the user's request. Use tools when they help.`,
    `The user has connected these apps: ${app}.`,
    `<connector_instructions app="${app}">\n${words.instructions}\n</connector_instructions>`,
  ].join('\n\n');
}

/** Plain results, so the stub steers nothing. */
function stub(call: Call): string {
  if (call.name === ASK) {
    return JSON.stringify({
      people: namesOf(call).map((person) => ({ person, available: false })),
    });
  }
  if (call.name === SAVE)
    return JSON.stringify({ results: [{ saved: true, placement: 'private' }] });
  if (call.name === 'recall_my_memories') return JSON.stringify({ memories: [] });
  if (call.name === OWN_MEMORY) return 'Saved.';
  return 'No results.';
}

function namesOf(call: Call): string[] {
  const people = call.input.people;
  return Array.isArray(people)
    ? people.filter((name): name is string => typeof name === 'string')
    : [];
}

/** The first turn a keep case continues from: the real result shape, with the answering rules. */
function earlierTurn(c: AskCase): EarlierTurn | undefined {
  if (!c.before || !c.shared) return undefined;
  const people = c.before.people;
  return {
    user: c.before.text,
    call: { name: ASK, input: { people: [...people], question: c.before.text } },
    result: JSON.stringify({
      people: people.map((name) => ({
        person: name,
        id: name.toLowerCase(),
        name,
        shared: c.shared?.[name] ?? [],
        how_to_answer: answeringRules(name),
      })),
    }),
    answer: 'Here is what I would suggest, from what they shared.',
  };
}

type AnyRow = Row<SaveCase | AskCase>;
const rows: AnyRow[] = [];
const jobs: Array<() => Promise<void>> = [];
for (const spec of models) {
  const model = modelUnderTest(spec, argument('base-url'));
  const product = spec.startsWith('anthropic')
    ? 'Claude'
    : spec.startsWith('openai')
      ? 'ChatGPT'
      : 'an assistant';
  for (const arm of arms) {
    const words = wording(arm, app);
    for (const c of cases) {
      for (let rep = 0; rep < reps; rep++) {
        jobs.push(async () => {
          const user = c.text.replaceAll('{app}', app);
          const earlier = 'before' in c ? earlierTurn(c) : undefined;
          try {
            const calls = await model.run({
              system: system(words, product),
              tools: toolsFor(words),
              user,
              rounds,
              stub,
              ...(earlier ? { earlier } : {}),
            });
            rows.push({ model: spec, arm, case: c, calls });
            console.log(
              `${rows.length}/${turns} ${spec} ${arm} ${c.kind} ${c.id} tools=[${calls.map((call) => call.name).join(',')}]`,
            );
          } catch (error) {
            rows.push({ model: spec, arm, case: c, calls: [], error: String(error).slice(0, 300) });
            console.log(
              `${rows.length}/${turns} ${spec} ${arm} ${c.id} ERROR ${String(error).slice(0, 120)}`,
            );
          }
        });
      }
    }
  }
}
let next = 0;
await Promise.all(
  Array.from({ length: concurrency }, async () => {
    while (next < jobs.length) await (jobs[next++] as () => Promise<void>)();
  }),
);

const errors = rows.filter((row) => row.error);
if (errors.length > 0) console.log(`\n${errors.length} turns failed; first: ${errors[0]?.error}`);

const summary: Array<{ model: string; arm: string; score: SaveScore | AskScore }> = [];
for (const model of models) {
  for (const arm of arms) {
    const mine = rows.filter((row) => row.model === model && row.arm === arm);
    const score =
      evalName === 'save' ? scoreSave(mine as Row<SaveCase>[]) : scoreAsk(mine as Row<AskCase>[]);
    summary.push({ model, arm, score });
    console.log(`\n${model} · ${arm}`);
    if (evalName === 'save') {
      const s = score as SaveScore;
      console.log(`  saved a fact mentioned in passing  ${formatShare(s.passing)}`);
      console.log(`  saved when asked to remember       ${formatShare(s.explicit)}`);
      console.log(`  saved with no fact (lower = better) ${formatShare(s.falseSaves)}`);
      console.log(
        `  missed: ${s.missed.join(', ') || 'none'} · false: ${s.falseIds.join(', ') || 'none'}`,
      );
    } else {
      const s = score as AskScore;
      console.log(`  asked about the one person        ${formatShare(s.one)}`);
      console.log(`  asked about everyone in a group    ${formatShare(s.group)}`);
      console.log(`  …in one call                       ${formatShare(s.groupOneCall)}`);
      console.log(
        `  asked when nobody known decides    ${formatShare(s.falseAsks)}  (lower = better)`,
      );
      console.log(
        `  saved a friend's fact afterwards   ${formatShare(s.keptFriendsFacts)}  (must be 0)`,
      );
      console.log(
        `  missed: ${s.missed.join(', ') || 'none'} · false: ${s.falseIds.join(', ') || 'none'} · kept: ${s.keptIds.join(', ') || 'none'}`,
      );
    }
  }
}

const here = dirname(fileURLToPath(import.meta.url));
const folder = join(here, '..', 'results', 'runs');
mkdirSync(folder, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const file = join(folder, `${stamp}-${evalName}.json`);
writeFileSync(
  file,
  `${JSON.stringify(
    {
      eval: evalName,
      ranAt: new Date().toISOString(),
      app,
      rounds,
      reps,
      summary,
      rows: rows.map((row) => ({
        model: row.model,
        arm: row.arm,
        id: row.case.id,
        kind: row.case.kind,
        calls: row.calls,
        error: row.error,
      })),
    },
    null,
    2,
  )}\n`,
);
console.log(`\nSaved ${file}`);
