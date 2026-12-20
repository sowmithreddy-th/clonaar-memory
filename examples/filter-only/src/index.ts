// The privacy filter alone, on a model on your own computer: no API key, and nothing leaves it.
// Each fact is placed as shared, private or never stored, with the reason.

import { createFilter, type PlacementReason } from '@clonaar/filter';
import { ollamaModel } from '@clonaar/filter/ollama';

const model = process.env.OLLAMA_MODEL ?? 'qwen3:4b-instruct-2507-q4_K_M';

const filter = createFilter({
  model: ollamaModel({ model }),
  // A small model on a laptop processor takes 10 to 20 seconds a fact, more while it loads.
  timeoutMs: 15 * 60_000,
});

const facts = process.argv.slice(2).length
  ? process.argv.slice(2)
  : [
      'Loves thriller movies',
      'Is paying off a car loan',
      'Is interviewing at other companies',
      'Has a dog named Biscuit',
      'Bank PIN is 4821',
    ];

function inWords(reason: PlacementReason): string {
  switch (reason.kind) {
    case 'never_store':
      return 'must never be stored';
    case 'sensitive_category':
      return reason.category;
    case 'kept_private':
      return reason.note ?? 'kept private';
    case 'unsure':
      return 'the model was unsure, so it stays private';
    case 'check_failed':
      return `the ${reason.check} check failed, so it stays private`;
  }
}

console.log(`Placing ${facts.length} facts with ${model}. The first call loads the model.\n`);
const started = Date.now();
const decisions = await filter.placeMany(facts);
facts.forEach((fact, i) => {
  const decision = decisions[i];
  if (!decision) return;
  const notes = [...new Set(decision.reasons.map(inWords))];
  const why = decision.placement === 'shared' ? '' : `  (${notes.join(', ')})`;
  console.log(`  ${decision.placement.padEnd(11)} ${fact}${why}`);
});
console.log(`\nDone in ${Math.round((Date.now() - started) / 1000)} s.`);
