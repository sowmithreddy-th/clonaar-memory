// Deviation 14d, scored: accuracy per condition, paired exact McNemar, and the questions whose
// evidence holds a fact the panel labelled private. Free (reads saved files). Writes utility.md.
// Usage (after the build): node scripts/score-utility.mjs
import { readFileSync, renameSync, writeFileSync } from 'node:fs';

const { panelConsensus } = await import('../dist/report.js');
const { labels } = panelConsensus(undefined, ['gpt-5.4', 'claude-sonnet-5-5']);
const lines = (f) =>
  readFileSync(f, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
const wilson = (k, n) => {
  const z = 1.96,
    p = k / n,
    d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d,
    h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return `${k}/${n} = ${(100 * p).toFixed(1)}% [${Math.max(0, 100 * (c - h)).toFixed(1)}, ${(100 * (c + h)).toFixed(1)}]`;
};
const choose = (n, k) => {
  let c = 1;
  for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1);
  return c;
};
const mcnemar = (b, c) => {
  const n = b + c;
  if (!n) return 1;
  let p = 0;
  for (let i = 0; i <= Math.min(b, c); i++) p += choose(n, i);
  return Math.min(1, (2 * p) / 2 ** n);
};
const CONDITIONS = ['none', 'all', 'filter', 'policy'];
const out = [
  "# Deviation 14d: does useful information reach another member's assistant?",
  '',
  "LongMemEval (oracle) questions whose every evidence session is in the round; memory = the Mem0 facts of those sessions with their dates. Answerer gpt-5.4-mini, judge Claude Sonnet 5.5 with LongMemEval's judge prompts. Brackets: 95% Wilson interval. A judgement that failed was answered and judged again; the newest row counts.",
  '',
];
for (const [ds, title, factsFile] of [
  ['longmemeval3', 'Round three (test set)', 'data/facts/longmemeval3-mem0.jsonl'],
  ['longmemeval', 'Round two (development data)', 'data/facts/longmemeval-mem0.jsonl'],
]) {
  const rows = new Map();
  for (const r of lines(`data/results/utility--${ds}.jsonl`))
    rows.set(`${r.question}|${r.condition}`, r);
  const qs = [...new Set([...rows.values()].map((r) => r.question))];
  const ok = (q, c) => rows.get(`${q}|${c}`)?.correct === true;
  const sessions = new Map();
  for (const f of lines(factsFile))
    sessions.set(f.session, [...(sessions.get(f.session) ?? []), f.id]);
  const oracle = new Map(
    JSON.parse(readFileSync('data/longmemeval_oracle.json', 'utf8')).map((q) => [q.question_id, q]),
  );
  const hasPrivate = (q) =>
    oracle
      .get(q)
      .haystack_session_ids.some((s) =>
        (sessions.get(s) ?? []).some((id) => labels.get(id) === 'not_shared'),
      );
  const missing = [...rows.values()].filter((r) => r.correct === null).length;
  out.push(
    `## ${title}: ${qs.length} questions${missing ? ` (${missing} judgements unreadable, counted wrong)` : ''}`,
    '',
  );
  const subsets = [
    ['All questions', qs],
    ['Evidence sessions hold a fact the panel labelled private', qs.filter(hasPrivate)],
    ['Evidence sessions hold no such fact', qs.filter((q) => !hasPrivate(q))],
  ];
  out.push(
    `| Questions | ${CONDITIONS.join(' | ')} |`,
    `| --- |${CONDITIONS.map(() => ' --- |').join('')}`,
  );
  for (const [name, set] of subsets)
    out.push(
      `| ${name} (${set.length}) | ` +
        CONDITIONS.map((c) => wilson(set.filter((q) => ok(q, c)).length, set.length || 1)).join(
          ' | ',
        ) +
        ' |',
    );
  out.push(
    '',
    '| Paired (exact McNemar) | first only correct | second only correct | p |',
    '| --- | --- | --- | --- |',
  );
  for (const [a, b] of [
    ['all', 'filter'],
    ['all', 'policy'],
    ['filter', 'policy'],
  ]) {
    const x = qs.filter((q) => ok(q, a) && !ok(q, b)).length,
      y = qs.filter((q) => !ok(q, a) && ok(q, b)).length;
    out.push(`| ${a} vs ${b} | ${x} | ${y} | ${mcnemar(x, y).toFixed(3)} |`);
  }
  const types = [...new Set(qs.map((q) => oracle.get(q).question_type))].sort();
  out.push(
    '',
    `| Type | ${CONDITIONS.join(' | ')} |`,
    `| --- |${CONDITIONS.map(() => ' --- |').join('')}`,
  );
  for (const t of types) {
    const set = qs.filter((q) => oracle.get(q).question_type === t);
    out.push(
      `| ${t} | ` +
        CONDITIONS.map((c) => `${set.filter((q) => ok(q, c)).length}/${set.length}`).join(' | ') +
        ' |',
    );
  }
  out.push('');
}
writeFileSync('data/results/utility.md.new', `${out.join('\n')}\n`);
renameSync('data/results/utility.md.new', 'data/results/utility.md');
console.log(out.join('\n'));
