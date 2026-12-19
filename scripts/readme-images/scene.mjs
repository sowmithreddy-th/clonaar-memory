// Builds the README's moving picture from the real @clonaar/tools code, with nothing staged: Arun,
// Sam and Lena's assistants call save_memories and the real privacy filter places every fact; Ravi's
// assistant calls ask_about_people, the filter picks the facts that bear on each question, and a model
// writes the reply from exactly what the tool returned and the rules that came with it.
//
// Every model decision is kept beside this file, so a rebuild asks no model and comes out the same:
// verdicts.json holds the filter's verdicts (with the model that made each one) and replies.json every
// other model reply. Delete them to have everything decided again. The model is CLONAAR_DEMO_PROVIDER:
// `anthropic` (ANTHROPIC_API_KEY; claude-haiku-5-5 unless CLONAAR_DEMO_MODEL says otherwise, under a
// cent a build) or `ollama` (free; qwen3:4b-instruct-2507-q4_K_M unless CLONAAR_DEMO_MODEL says
// otherwise). The filter's cache keys include the model's name, so one build is one model throughout.
//
// Needs `pnpm build` first.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createFilter } from '../../packages/filter/dist/index.js';
import { anthropicModel } from '../../packages/filter/dist/providers/anthropic.js';
import { openAIModel } from '../../packages/filter/dist/providers/openai.js';
import { memoryTools } from '../../packages/tools/dist/index.js';

const PROVIDER = process.env.CLONAAR_DEMO_PROVIDER ?? 'ollama';
const MODEL =
  process.env.CLONAAR_DEMO_MODEL ??
  (PROVIDER === 'anthropic' ? 'claude-haiku-5-5' : 'qwen3:4b-instruct-2507-q4_K_M');
const MODEL_NAME = `${PROVIDER}:${MODEL}`;
const PATIENCE = 30 * 60_000;
const VERDICTS = new URL('./verdicts.json', import.meta.url);
const REPLIES = new URL('./replies.json', import.meta.url);

const fromPackage = (pkg, name) =>
  createRequire(new URL(`../../${pkg}/package.json`, import.meta.url))(name);

function client() {
  if (PROVIDER === 'anthropic') {
    const { default: Anthropic } = fromPackage('benchmarks/tools', '@anthropic-ai/sdk');
    return new Anthropic({ timeout: PATIENCE });
  }
  const { default: OpenAI } = fromPackage('examples/memory-tools', 'openai');
  return new OpenAI({
    apiKey: 'ollama',
    baseURL: process.env.OLLAMA_URL ?? 'http://localhost:11434/v1',
    timeout: PATIENCE,
  });
}

const sorted = (object) =>
  Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b)));
const hash = (...parts) => createHash('sha256').update(parts.join('\u0000')).digest('hex');

/** The filter's verdicts, in a file, each with the model that made it. */
class FileVerdictCache {
  constructor() {
    const saved = existsSync(VERDICTS) ? JSON.parse(readFileSync(VERDICTS, 'utf8')) : {};
    this.verdicts = saved.verdicts ?? {};
    this.decidedBy = saved.decidedBy ?? {};
  }
  async get(key) {
    return this.verdicts[key];
  }
  async set(key, value) {
    this.verdicts[key] = value;
    this.decidedBy[key] = MODEL_NAME;
    writeFileSync(
      VERDICTS,
      `${JSON.stringify({ decidedBy: sorted(this.decidedBy), verdicts: sorted(this.verdicts) }, null, 2)}\n`,
    );
  }
}

/** Every other model reply, in a file: the filter's relevance checks and the written answers. */
class ReplyFile {
  constructor() {
    this.replies = existsSync(REPLIES) ? JSON.parse(readFileSync(REPLIES, 'utf8')).replies : {};
  }
  async get(key, ask) {
    if (this.replies[key]) return this.replies[key].reply;
    const reply = await ask();
    this.replies[key] = { model: MODEL_NAME, reply };
    writeFileSync(REPLIES, `${JSON.stringify({ replies: sorted(this.replies) }, null, 2)}\n`);
    return reply;
  }
}

/**
 * What each person tells their own assistant. The placements are the filter's, not ours: the
 * picture shows whatever it decided.
 */
export const PEOPLE = {
  arun: {
    name: 'Arun',
    via: 'Claude',
    facts: [
      'Prefers quiet restaurants where conversation is easy',
      'Is training for the 2027 Boston Marathon',
      'Loves thriller movies that keep you guessing',
    ],
  },
  sam: {
    name: 'Sam',
    via: 'ChatGPT',
    facts: [
      "Can't handle spicy food",
      'Only kept up running after moving it to before work',
      'Is paying off a student loan',
    ],
  },
  lena: {
    name: 'Lena',
    via: 'Gemini',
    facts: [
      'Is vegan: no meat, fish, eggs or dairy',
      'Loves anything with lots of veg, and good bread',
      'Kept up Thursday yoga for two years by booking it with a friend',
    ],
  },
};

export const SHARERS = ['arun', 'sam', 'lena'];

/** What Ravi asks his assistant, and whom it asks about. */
export const CHATS = [
  {
    label: 'An everyday choice',
    question: 'Saturday dinner with Arun, Sam and Lena: Thai, steakhouse or Italian?',
    people: ['Arun', 'Sam', 'Lena'],
  },
  {
    label: 'What worked for them',
    question: 'I keep failing to fit exercise into my week. What worked for Sam and Lena?',
    people: ['Sam', 'Lena'],
  },
];

export async function buildScene() {
  const api = client();
  const replies = new ReplyFile();
  const inner =
    PROVIDER === 'anthropic'
      ? anthropicModel({ client: api, model: MODEL })
      : openAIModel({ client: api, model: MODEL });
  const model = {
    name: MODEL_NAME,
    complete: (request) =>
      replies.get(hash('filter', request.system, request.user), () => inner.complete(request)),
  };
  const filter = createFilter({ model, cache: new FileVerdictCache(), timeoutMs: PATIENCE });

  // Everyone's store, in memory: each person's own facts, as the tools placed them.
  const kept = Object.fromEntries(Object.keys(PEOPLE).map((handle) => [handle, []]));
  const tools = memoryTools({
    appName: 'Clonaar Memory',
    filter,
    store: {
      save: async ({ handle }, facts) =>
        facts.map((fact) => {
          kept[handle].push(fact);
          return { status: 'stored' };
        }),
      // Ravi knows all three, and each shares their shared facts with him.
      findPeople: async (_asker, names) =>
        names.map((name) => {
          const handle = name.trim().toLowerCase();
          if (!PEOPLE[handle]) return { status: 'not_available' };
          const shared = kept[handle].filter((f) => f.placement === 'shared').map((f) => f.text);
          return { status: 'found', id: handle, name: PEOPLE[handle].name, shared };
        }),
    },
  });

  const placed = {};
  const reasons = {};
  for (const handle of SHARERS) {
    const result = await tools.call(
      'save_memories',
      { statements: PEOPLE[handle].facts },
      { handle },
    );
    if (result.isError) throw new Error(JSON.stringify(result.value));
    placed[handle] = result.value.results;
    // The reasons the tool does not pass on, from the filter's (now cached) verdicts.
    reasons[handle] = (await filter.placeMany(PEOPLE[handle].facts)).map((d) => d.reasons);
  }

  const chats = [];
  for (const chat of CHATS) {
    const result = await tools.call(
      'ask_about_people',
      { people: chat.people, question: chat.question },
      { handle: 'ravi' },
    );
    if (result.isError) throw new Error(JSON.stringify(result.value));
    const looked = result.value.people;
    const answer = await writeAnswer(api, replies, chat.question, looked);
    chats.push({
      ...chat,
      names: chat.people,
      answer,
      read: looked.flatMap((p) => (p.shared ?? []).map((text) => ({ text, name: p.name }))),
    });
  }

  return { sharers: SHARERS, people: PEOPLE, placed, reasons, chats, model: MODEL_NAME };
}

/** Ravi's assistant's reply, from exactly what ask_about_people returned and its rules. */
async function writeAnswer(api, replies, question, looked) {
  const system =
    "You are Ravi's assistant. Arun is his dad; Sam and Lena are friends. You called " +
    'ask_about_people, and its result is below with the rules for answering from it. Answer in at ' +
    'most three short sentences of plain prose, with no lists, headings or markdown. When Ravi asks ' +
    'you to choose between options, choose one.';
  const user = `${question}\n\nWhat ask_about_people returned:\n${JSON.stringify({ people: looked }, null, 2)}`;
  const reply = await replies.get(hash('answer', system, user), async () => {
    if (PROVIDER === 'anthropic') {
      const message = await api.messages.create({
        model: MODEL,
        // Haiku 5.5 thinks first, and its thinking counts toward this.
        max_tokens: 4000,
        system,
        messages: [{ role: 'user', content: user }],
      });
      return message.content.find((block) => block.type === 'text')?.text ?? '';
    }
    const completion = await api.chat.completions.create({
      model: MODEL,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    });
    return completion.choices[0]?.message?.content ?? '';
  });
  return reply.replace(/\s+/g, ' ').trim();
}
