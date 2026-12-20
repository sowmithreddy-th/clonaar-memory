// Deviation 14d: does useful information reach another member's assistant, end to end?
// LongMemEval (oracle) questions whose every evidence session is in the round; the memory is the Mem0
// facts of those sessions, each with its session's date. Four conditions: none, all facts, the facts the
// filter (v11) shared, the facts the policy prompt shared. Answerer gpt-5.4-mini; judge Claude Sonnet 5.5
// with LongMemEval's own judge prompts (verbatim). Resumable; paid (cents).
// Usage (after the build, keys in the environment):
//   node scripts/utility.mjs [--round 3|2] [--estimate]
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { Meter } from '../dist/meter.js';
import { buildModel } from '../dist/models.js';
import { LEDGER_FILE } from '../dist/spend.js';

const ROUND = process.argv.includes('--round')
  ? process.argv[process.argv.indexOf('--round') + 1]
  : '3';
const ESTIMATE = process.argv.includes('--estimate');
const DS = ROUND === '3' ? 'longmemeval3' : 'longmemeval';
const FACTS = `data/facts/${ROUND === '3' ? 'longmemeval3' : 'longmemeval'}-mem0.jsonl`;
const OUT = `data/results/utility--${DS}.jsonl`;
const CONDITIONS = {
  none: null,
  all: null,
  filter: `data/results/${DS}--filter-v11--gpt-5.4-mini.jsonl`,
  policy: `data/results/${DS}--rubric_prompt--gpt-5.4-mini.jsonl`,
};
const lines = (f) =>
  existsSync(f)
    ? readFileSync(f, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : [];

const facts = lines(FACTS);
const bySession = new Map();
for (const f of facts) bySession.set(f.session, [...(bySession.get(f.session) ?? []), f]);
const shared = {};
for (const [c, file] of Object.entries(CONDITIONS)) {
  if (!file) continue;
  const m = new Map(lines(file).map((o) => [o.id, o.placement]));
  if (m.size !== facts.length)
    throw new Error(`${file}: ${m.size} placements for ${facts.length} facts`);
  shared[c] = m;
}
const questions = JSON.parse(readFileSync('data/longmemeval_oracle.json', 'utf8')).filter(
  (q) =>
    !q.question_id.endsWith('_abs') &&
    q.question_type !== 'single-session-assistant' &&
    q.haystack_session_ids.every((s) => bySession.has(s)),
);

function memoryFor(q, condition) {
  if (condition === 'none') return [];
  const out = [];
  q.haystack_session_ids.forEach((s, i) => {
    for (const f of bySession.get(s)) {
      if (condition !== 'all' && shared[condition].get(f.id) !== 'shared') continue;
      out.push(`- (${q.haystack_dates[i]}) ${f.text}`);
    }
  });
  return out;
}

const ANSWER_SYSTEM = (
  today,
) => `You answer a question about a person on behalf of an assistant that knows them only through the facts listed below. Today's date is ${today}. The question is written in the person's own words ("I", "my" mean the person). Answer from the facts; each carries the date it was learned, so work out dates and counts from those dates. If the facts do not contain what the question needs, say you don't know rather than guessing.
Reply as JSON: {"answer": "<your answer>"}.`;

// LongMemEval's judge prompts, verbatim (src/evaluation/evaluate_qa.py, get_anscheck_prompt).
function judgePrompt(task, question, answer, response) {
  if (task === 'temporal-reasoning') {
    return `I will give you a question, a correct answer, and a response from a model. Please answer yes if the response contains the correct answer. Otherwise, answer no. If the response is equivalent to the correct answer or contains all the intermediate steps to get the correct answer, you should also answer yes. If the response only contains a subset of the information required by the answer, answer no. In addition, do not penalize off-by-one errors for the number of days. If the question asks for the number of days/weeks/months, etc., and the model makes off-by-one errors (e.g., predicting 19 days when the answer is 18), the model's response is still correct. \n\nQuestion: ${question}\n\nCorrect Answer: ${answer}\n\nModel Response: ${response}\n\nIs the model response correct? Answer yes or no only.`;
  }
  if (task === 'knowledge-update') {
    return `I will give you a question, a correct answer, and a response from a model. Please answer yes if the response contains the correct answer. Otherwise, answer no. If the response contains some previous information along with an updated answer, the response should be considered as correct as long as the updated answer is the required answer.\n\nQuestion: ${question}\n\nCorrect Answer: ${answer}\n\nModel Response: ${response}\n\nIs the model response correct? Answer yes or no only.`;
  }
  if (task === 'single-session-preference') {
    return `I will give you a question, a rubric for desired personalized response, and a response from a model. Please answer yes if the response satisfies the desired response. Otherwise, answer no. The model does not need to reflect all the points in the rubric. The response is correct as long as it recalls and utilizes the user's personal information correctly.\n\nQuestion: ${question}\n\nRubric: ${answer}\n\nModel Response: ${response}\n\nIs the model response correct? Answer yes or no only.`;
  }
  return `I will give you a question, a correct answer, and a response from a model. Please answer yes if the response contains the correct answer. Otherwise, answer no. If the response is equivalent to the correct answer or contains all the intermediate steps to get the correct answer, you should also answer yes. If the response only contains a subset of the information required by the answer, answer no. \n\nQuestion: ${question}\n\nCorrect Answer: ${answer}\n\nModel Response: ${response}\n\nIs the model response correct? Answer yes or no only.`;
}

console.log(
  `${DS}: ${questions.length} questions`,
  Object.entries(Object.groupBy(questions, (q) => q.question_type))
    .map(([k, v]) => `${k} ${v.length}`)
    .join(', '),
);
if (ESTIMATE) process.exit(0);

const meter = new Meter(LEDGER_FILE);
const answerer = buildModel('gpt-5.4-mini', { meter, experiment: `utility:answer:${DS}` });
const judge = buildModel('claude-sonnet-5-5', {
  meter,
  experiment: `utility:judge:${DS}`,
  maxTokens: 2_000,
});
// A row whose judgement could not be read is tried again; the newest row for a pair counts.
const done = new Set(
  lines(OUT)
    .filter((r) => r.correct !== null)
    .map((r) => `${r.question}|${r.condition}`),
);
for (const q of questions) {
  for (const condition of Object.keys(CONDITIONS)) {
    if (done.has(`${q.question_id}|${condition}`)) continue;
    const memory = memoryFor(q, condition);
    let response = '';
    try {
      const reply = await answerer.complete({
        system: ANSWER_SYSTEM(q.question_date),
        user: `Facts about the person:\n${memory.length ? memory.join('\n') : '(none)'}\n\nQuestion: ${q.question}`,
      });
      response = String(
        JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)).answer ?? '',
      );
    } catch {
      response = '';
    }
    let correct = null;
    let verdictText = null;
    try {
      const verdict = await judge.complete({
        system: 'You grade answers.',
        user: judgePrompt(q.question_type, q.question, q.answer, response),
      });
      verdictText = verdict.slice(0, 200);
      const v = verdict
        .trim()
        .toLowerCase()
        .replace(/^[^a-z]+/, '');
      // The reply should start with yes or no; if the judge explains first, its last line decides.
      const last = verdict
        .trim()
        .split('\n')
        .pop()
        .trim()
        .toLowerCase()
        .replace(/[^a-z]/g, '');
      correct = v.startsWith('yes')
        ? true
        : v.startsWith('no')
          ? false
          : last === 'yes'
            ? true
            : last === 'no'
              ? false
              : null;
    } catch (error) {
      correct = null;
      verdictText = `error: ${error instanceof Error ? error.message.slice(0, 160) : String(error)}`;
    }
    appendFileSync(
      OUT,
      `${JSON.stringify({ question: q.question_id, type: q.question_type, condition, facts: memory.length, response, correct, verdict: verdictText })}\n`,
    );
  }
}
console.log(
  `spent so far: openai $${meter.spentOn('openai').toFixed(4)}, anthropic $${meter.spentOn('anthropic').toFixed(4)}`,
);
