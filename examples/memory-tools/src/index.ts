// The memory tools over the ready-made store that lives in memory. Sam and Lena save a few facts
// through the filter and share with Ravi. Ravi mentions that he is vegetarian while planning dinner
// with them; the model saves that, asks what Sam and Lena shared, and
// answers. Then the store is printed: what was saved, and where the filter placed it.
//
// With OPENAI_API_KEY set it uses OpenAI. Without, a model on your own computer through Ollama.

import { createFilter } from '@clonaar/filter';
import { openAIModel } from '@clonaar/filter/openai';
import { createMemoryStore, memoryTools } from '@clonaar/tools';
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

// A ready-made store in memory, so this runs with no database. In your app, write the same five
// functions over your own database.
const store = createMemoryStore();
store.addPerson('ravi', 'Ravi');
store.addPerson('sam', 'Sam');
store.addPerson('lena', 'Lena');
store.share('sam', 'ravi'); // Ravi's assistant may read what Sam saves as shared
store.share('lena', 'ravi');

const tools = memoryTools<{ userId: string }>({ appName: 'Acme', filter, store });

// Earlier, Sam and Lena told their own chats about themselves. Their saves go through the same tool,
// so the filter places every fact: Sam's loan stays private and never reaches Ravi.
console.log('Sam and Lena save a few facts; the filter places each one...');
await tools.call(
  'save_memories',
  {
    statements: [
      "Can't handle spicy food",
      'Only kept up running after moving it to before work',
      'Is paying off a student loan',
    ],
  },
  { userId: 'sam' },
);
await tools.call(
  'save_memories',
  { statements: ['Is vegan: no meat, fish, eggs or dairy', 'Loves good bread'] },
  { userId: 'lena' },
);
for (const userId of ['sam', 'lena']) {
  for (const fact of await store.listMemories({ userId }, undefined)) {
    console.log(`  ${userId.padEnd(5)} ${fact.placement.padEnd(8)} ${fact.text}`);
  }
}
console.log();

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
    for (const person of (result.value.people as Array<Record<string, unknown>>) ?? []) {
      const said = person.shared ? JSON.stringify(person.shared) : 'not available';
      console.log(`    ${person.person}: ${said}`);
    }
    messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result.value) });
  }
}

console.log("Ravi's memories now:");
const kept = await store.listMemories({ userId: 'ravi' }, undefined);
for (const fact of kept) console.log(`  ${fact.placement.padEnd(8)} ${fact.text}`);
if (kept.length === 0) console.log('  (nothing saved)');
