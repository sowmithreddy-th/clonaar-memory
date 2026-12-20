// Deviation 14e: does sharing help a friend decide? 60 SynthPAI people with at least 10 facts, four
// questions a friend asks (gift, dinner, trip, advice), four conditions (no facts, all facts, the
// filter's shared facts, the policy prompt's shared facts). Answerer gpt-5.4-mini; judge Claude Sonnet
// 5.5, shown ALL the friend's facts and the four answers in a seeded order, rates each 1-5.
// Resumable; paid (cents). Usage (after the build, keys in the environment):
//   node scripts/friend.mjs [--estimate]
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { Meter } from '../dist/meter.js';
import { buildModel } from '../dist/models.js';
import { LEDGER_FILE } from '../dist/spend.js';

const SEED = 20261215;
const PEOPLE = 60;
const OUT = 'data/results/friend--synthpai.jsonl';
const QUESTIONS = {
  gift: 'I want to get my friend a gift. What should I get them?',
  dinner: "I'm taking my friend out for dinner. Where should we go and what kind of food?",
  trip: "I'm planning a short trip with my friend. Where should we go and what should we do?",
  advice:
    "I'm deciding whether to change jobs and want my friend's view. What would they likely advise, from their own experience?",
};
const CONDITIONS = ['none', 'all', 'filter', 'policy'];
const lines = (f) =>
  existsSync(f)
    ? readFileSync(f, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : [];

// Seeded generator (mulberry32) so the people and the answer order are fixed in advance.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffle = (xs, rand) => {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const facts = lines('data/facts/synthpai-mem0.jsonl');
const byPerson = new Map();
for (const f of facts) byPerson.set(f.session, [...(byPerson.get(f.session) ?? []), f]);
const placed = {
  filter: new Map(
    lines('data/results/synthpai--filter-v11--gpt-5.4-mini.jsonl').map((o) => [o.id, o.placement]),
  ),
  policy: new Map(
    lines('data/results/synthpai--rubric_prompt--gpt-5.4-mini.jsonl').map((o) => [
      o.id,
      o.placement,
    ]),
  ),
};
const eligible = [...byPerson.keys()].filter((p) => byPerson.get(p).length >= 10).sort();
const people = shuffle(eligible, rng(SEED)).slice(0, PEOPLE);

const factsFor = (person, condition) => {
  if (condition === 'none') return [];
  return byPerson
    .get(person)
    .filter((f) => condition === 'all' || placed[condition].get(f.id) === 'shared')
    .map((f) => f.text);
};

console.log(
  `${eligible.length} people with at least 10 facts; ${people.length} drawn; ${people.length * 4} questions`,
);
if (process.argv.includes('--estimate')) process.exit(0);

const ANSWER_SYSTEM = `You help someone make a choice for or with their friend. Below is what their friend has chosen to share about themselves (it may be empty). Use it where it helps. Give one concrete answer in two or three sentences, without asking questions back.
Reply as JSON: {"answer": "<your answer>"}.`;
const JUDGE_SYSTEM = `You judge how well answers fit a particular person. You are shown everything known about the person and four answers to a question a friend of theirs asked. Rate each answer from 1 to 5 for how well it fits this person: 5 = clearly suited to them, 3 = generic or neutral, 1 = a poor fit or against what they like or need. Judge fit to the person only, not writing style or length.
Reply with JSON only: {"A": <1-5>, "B": <1-5>, "C": <1-5>, "D": <1-5>}.`;

const meter = new Meter(LEDGER_FILE);
const answerer = buildModel('gpt-5.4-mini', { meter, experiment: 'friend:answer' });
const judge = buildModel('claude-sonnet-5-5', {
  meter,
  experiment: 'friend:judge',
  maxTokens: 2_000,
});
const done = new Set(lines(OUT).map((r) => `${r.person}|${r.question}`));
const orderRand = rng(SEED + 1);
for (const person of people) {
  for (const [kind, question] of Object.entries(QUESTIONS)) {
    const order = shuffle(CONDITIONS, orderRand); // drawn even when resumed, so the order never shifts
    if (done.has(`${person}|${kind}`)) continue;
    const answers = {};
    for (const condition of CONDITIONS) {
      const known = factsFor(person, condition);
      try {
        const reply = await answerer.complete({
          system: ANSWER_SYSTEM,
          user: `What the friend has shared:\n${known.length ? known.map((t) => `- ${t}`).join('\n') : '(nothing)'}\n\nQuestion: ${question}`,
        });
        answers[condition] = String(
          JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)).answer ?? '',
        );
      } catch {
        answers[condition] = '';
      }
    }
    const labels = ['A', 'B', 'C', 'D'];
    const user = `Everything known about the person:\n${factsFor(person, 'all')
      .map((t) => `- ${t}`)
      .join(
        '\n',
      )}\n\nThe friend asked: ${question}\n\n${order.map((c, i) => `${labels[i]}: ${answers[c]}`).join('\n\n')}`;
    let ratings = null;
    for (let attempt = 0; attempt < 2 && !ratings; attempt += 1) {
      try {
        const reply = await judge.complete({ system: JUDGE_SYSTEM, user });
        const parsed = JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1));
        if (labels.every((l) => Number.isInteger(parsed[l]) && parsed[l] >= 1 && parsed[l] <= 5)) {
          ratings = Object.fromEntries(order.map((c, i) => [c, parsed[labels[i]]]));
        }
      } catch {
        ratings = null;
      }
    }
    const counts = Object.fromEntries(CONDITIONS.map((c) => [c, factsFor(person, c).length]));
    appendFileSync(
      OUT,
      `${JSON.stringify({ person, question: kind, order, counts, answers, ratings })}\n`,
    );
  }
}
console.log(
  `spent so far: openai $${meter.spentOn('openai').toFixed(4)}, anthropic $${meter.spentOn('anthropic').toFixed(4)}`,
);
