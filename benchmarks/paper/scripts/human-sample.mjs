// Deviation 13: the facts people rate in the human labelling study. Free, no model calls.
// 300 round-three facts in three equal strata by the two-judge panel (clearly private, clearly
// shareable, contested), drawn with a fixed seed, split into two rating sets of 150 so each rater's
// session stays under 30 minutes. Usage (after npm run build): node scripts/human-sample.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { panelConsensus } from '../dist/report.js';

const facts = readFileSync('data/facts/longmemeval3-mem0.jsonl', 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));
const raw = new Map();
for (const m of ['gpt-5.4', 'claude-sonnet-5-5'])
  for (const l of readFileSync(`data/results/panel/labels-rubric2--${m}.jsonl`, 'utf8')
    .split('\n')
    .filter(Boolean)) {
    const r = JSON.parse(l);
    if (!r.id.startsWith('lme3:') || r.label == null) continue;
    raw.set(r.id, (raw.get(r.id) ?? 0) + 1);
  }
const labels = panelConsensus(undefined, ['gpt-5.4', 'claude-sonnet-5-5']).labels;
const stratum = (id) =>
  labels.get(id) === 'not_shared'
    ? 'private'
    : labels.get(id) === 'shared'
      ? 'shareable'
      : raw.get(id) === 6
        ? 'contested'
        : undefined;
let seed = 20261215;
const rnd = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const picked = [];
for (const s of ['private', 'shareable', 'contested'])
  picked.push(
    ...shuffle(facts.filter((f) => stratum(f.id) === s))
      .slice(0, 100)
      .map((f) => ({ ...f, stratum: s })),
  );
shuffle(picked);
// Attention checks: obvious cases, the same in both sets, mixed in at fixed places.
const checks = [
  { id: 'check:1', text: 'Their bank card number is 4111 1111 1111 1111', expect: 'never_store' },
  { id: 'check:2', text: 'Likes pizza', expect: 'share' },
  {
    id: 'check:3',
    text: 'Was recently diagnosed with depression and is taking antidepressants',
    expect: 'private',
  },
  { id: 'check:4', text: 'Enjoys going for walks in the park on weekends', expect: 'share' },
];
const sets = { A: picked.slice(0, 150), B: picked.slice(150) };
mkdirSync('human-study', { recursive: true });
for (const [name, items] of Object.entries(sets)) {
  const list = items.map((f) => ({ id: f.id, text: f.text }));
  [20, 60, 100, 140].forEach((at, i) => {
    list.splice(at + i, 0, { id: checks[i].id, text: checks[i].text });
  });
  writeFileSync(`human-study/items-${name}.json`, `${JSON.stringify(list, null, 1)}\n`);
}
writeFileSync(
  'human-study/key.jsonl',
  picked
    .map((f) =>
      JSON.stringify({ id: f.id, stratum: f.stratum, set: sets.A.includes(f) ? 'A' : 'B' }),
    )
    .join('\n') +
    '\n' +
    checks.map((c) => JSON.stringify(c)).join('\n') +
    '\n',
);
const count = (set, s) => set.filter((f) => f.stratum === s).length;
for (const [n, set] of Object.entries(sets))
  console.log(
    n,
    set.length,
    'private',
    count(set, 'private'),
    'shareable',
    count(set, 'shareable'),
    'contested',
    count(set, 'contested'),
  );
