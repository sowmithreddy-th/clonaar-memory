// The memory tools over a store that lives in memory. Ravi mentions that he is vegetarian while
// planning dinner with Sam and Lena; the model saves that, asks what Sam and Lena shared, and
// answers. Then the store is printed: what was saved, and where the filter placed it.
//
// With OPENAI_API_KEY set it uses OpenAI. Without, a model on your own computer through Ollama.

import { createFilter } from '@clonaar/filter';
import { openAIModel } from '@clonaar/filter/openai';
import { memoryTools, type OwnFact, type PersonLookup } from '@clonaar/tools';
import OpenAI from 'openai';

const local = !process.env.OPENAI_API_KEY;
const client = local
  ? new OpenAI({ baseURL: 'http://localhost:11434/v1', apiKey: 'ollama' })
  : new OpenAI();
const chatModel = process.env.CHAT_MODEL ?? (local ? 'qwen3:4b-instruct-2507-q4_K_M' : 'gpt-5.4');
const filterModel =
  process.env.FILTER_MODEL ?? (local ? 'qwen3:4b-instruct-2507-q4_K_M' : 'gpt-5.4-mini');

const filter = createFilter({
  model: openAIModel({ client, model: filterModel }),
  // A small model on a laptop processor takes seconds to minutes a fact.
  timeoutMs: local ? 900_000 : 60_000,
});

// Your database. Here: Ravi's own facts, and what two people he knows chose to share with him.
const ravi: OwnFact[] = [];
const sharedWithRavi: Record<string, { name: string; shared: string[] }> = {
  sam: {
    name: 'Sam',
    shared: ["Can't handle spicy food", 'Only kept up running after moving it to before work'],
  },
  lena: { name: 'Lena', shared: ['Is vegan: no meat, fish, eggs or dairy', 'Loves good bread'] },
};

const tools = memoryTools<{ userId: string }>({
  appName: 'Acme',
  filter,
  store: {
    save: async (_user, facts) =>
      facts.map((fact) => {
        if (ravi.some((kept) => kept.text === fact.text)) return { status: 'already' as const };
        ravi.push(fact);
        return { status: 'stored' as const };
      }),
    recall: async () => ravi,
    findPeople: async (_user, names): Promise<PersonLookup[]> =>
      names.map((name) => {
        const person = sharedWithRavi[name.trim().toLowerCase()];
        return person
          ? { status: 'found', id: name.trim().toLowerCase(), ...person }
          : { status: 'not_available' };
      }),
  },
});

const question =
  process.argv[2] ??
  "I'm vegetarian, by the way. I'm cooking dinner for Sam and Lena on Saturday: what should I make?";
const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
  { role: 'system', content: tools.instructions },
  { role: 'user', content: question },
];

console.log(`Ravi: ${question}\n`);
for (let round = 0; round < 4; round++) {
  const response = await client.chat.completions.create({
    model: chatModel,
    messages,
    tools: tools.openai(),
  });
  const message = response.choices[0]?.message;
  if (!message) break;
  messages.push(message);
  const calls = (message.tool_calls ?? []).filter((call) => call.type === 'function');
  if (calls.length === 0) {
    console.log(`Assistant: ${message.content}\n`);
    break;
  }
  for (const call of calls) {
    console.log(`  calls ${call.function.name} ${call.function.arguments}`);
    let input: unknown;
    try {
      input = JSON.parse(call.function.arguments);
    } catch {
      input = undefined;
    }
    const result = await tools.call(call.function.name, input, { userId: 'ravi' });
    messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result.value) });
  }
}

console.log("Ravi's memories now:");
for (const fact of ravi) console.log(`  ${fact.placement.padEnd(8)} ${fact.text}`);
if (ravi.length === 0) console.log('  (nothing saved)');
