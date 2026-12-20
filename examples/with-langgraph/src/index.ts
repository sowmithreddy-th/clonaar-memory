// The privacy filter in front of a LangGraph memory store. Every fact is placed before it is
// saved: a secret is never stored, a private fact is kept for the user only, and other people's
// assistants read only the shared ones.
//
// Needs one of: ANTHROPIC_API_KEY, OPENAI_API_KEY, or Ollama running on this computer.

import { createFilter, modelFromEnvironment } from '@clonaar/filter';
import { InMemoryStore } from '@langchain/langgraph';
import { inWords, remember, sharedFacts } from './remember.js';

const found = await modelFromEnvironment({ kind: 'auto' }, { env: process.env, fetch });
if (!('model' in found)) {
  console.error('error' in found ? found.error : found.note);
  process.exit(1);
}
const local = found.label.endsWith('(Ollama)');
const filter = createFilter({
  model: found.model,
  // One request was measured on Claude Haiku 5.5 only; a small local model needs the two checks.
  mode: local ? 'two_checks' : 'one_request',
  timeoutMs: local ? 15 * 60_000 : 60_000,
});

const store = new InMemoryStore(); // or PostgresStore, or any other LangGraph store
const facts = [
  'Is into thriller movies',
  'Is saving to pay off an education loan',
  'Bank PIN is 4821',
];

console.log(`Placing ${facts.length} facts with ${found.label}.\n`);
for (const fact of facts) {
  const { placement, reasons, saved } = await remember(store, filter, 'sam', fact);
  const why = reasons.length ? ` (${inWords(reasons)})` : '';
  console.log(`${placement.padEnd(11)} ${(saved ? 'saved' : 'dropped').padEnd(8)} ${fact}${why}`);
}
console.log(
  `\nWhat other people's assistants may read about Sam: ${JSON.stringify(await sharedFacts(store, 'sam'))}`,
);
