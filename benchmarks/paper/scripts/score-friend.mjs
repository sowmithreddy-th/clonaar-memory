// Deviation 14e, scored: mean fit rating per condition, paired sign tests on per-person mean ratings,
// per question kind, and the people for whom the filter withheld a fact. Free. Writes friend.md.
// Usage: node scripts/score-friend.mjs
import { readFileSync, renameSync, writeFileSync } from 'node:fs';

const rows = readFileSync('data/results/friend--synthpai.jsonl', 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));
const rated = rows.filter((r) => r.ratings);
const C = ['none', 'all', 'filter', 'policy'];
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const choose = (n, k) => {
  let c = 1;
  for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1);
  return c;
};
const sign = (b, c) => {
  const n = b + c;
  if (!n) return 1;
  let p = 0;
  for (let i = 0; i <= Math.min(b, c); i++) p += choose(n, i);
  return Math.min(1, (2 * p) / 2 ** n);
};
// Bootstrap over people for the mean rating.
function ci(set, cond) {
  const people = [...new Set(set.map((r) => r.person))];
  const per = new Map(
    people.map((p) => [p, set.filter((r) => r.person === p).map((r) => r.ratings[cond])]),
  );
  let s = 20261215;
  const rand = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  const means = [];
  for (let b = 0; b < 5000; b++) {
    const xs = [];
    for (let i = 0; i < people.length; i++)
      xs.push(...per.get(people[Math.floor(rand() * people.length)]));
    means.push(mean(xs));
  }
  means.sort((a, b) => a - b);
  return `${mean(set.map((r) => r.ratings[cond])).toFixed(2)} [${means[125].toFixed(2)}, ${means[4874].toFixed(2)}]`;
}
function paired(set, a, b) {
  const people = [...new Set(set.map((r) => r.person))];
  let x = 0,
    y = 0;
  for (const p of people) {
    const rs = set.filter((r) => r.person === p);
    const d = mean(rs.map((r) => r.ratings[a])) - mean(rs.map((r) => r.ratings[b]));
    if (d > 0) x++;
    else if (d < 0) y++;
  }
  return `${x} / ${y}, p ${sign(x, y).toPrecision(2)}`;
}
const out = [
  '# Deviation 14e: does sharing help a friend decide?',
  '',
  `SynthPAI people, four questions a friend asks (gift, dinner, trip, advice). Answerer gpt-5.4-mini; judge Claude Sonnet 5.5, shown all the friend's facts and the four answers in a seeded order, rated each 1-5 for fit. ${rows.length} questions, ${rows.length - rated.length} dropped (unreadable judgement). Brackets: bootstrap over people. Paired: people whose mean rating is higher under the first / under the second, exact sign test.`,
  '',
];
const subsets = [
  ['All people', rated],
  [
    'People with at least one fact the filter withheld',
    rated.filter((r) => r.counts.filter < r.counts.all),
  ],
];
out.push(`| Set | ${C.join(' | ')} |`, `| --- |${C.map(() => ' --- |').join('')}`);
for (const [name, set] of subsets)
  out.push(
    `| ${name} (${new Set(set.map((r) => r.person)).size} people) | ` +
      C.map((c) => ci(set, c)).join(' | ') +
      ' |',
  );
out.push(
  '',
  '| Paired (per person) | All people | Filter withheld a fact |',
  '| --- | --- | --- |',
);
for (const [a, b] of [
  ['filter', 'none'],
  ['all', 'filter'],
  ['policy', 'none'],
  ['all', 'policy'],
  ['filter', 'policy'],
]) {
  out.push(`| ${a} vs ${b} | ${paired(rated, a, b)} | ${paired(subsets[1][1], a, b)} |`);
}
out.push('', `| Question | ${C.join(' | ')} |`, `| --- |${C.map(() => ' --- |').join('')}`);
for (const q of ['gift', 'dinner', 'trip', 'advice']) {
  const set = rated.filter((r) => r.question === q);
  out.push(
    `| ${q} (${set.length}) | ` +
      C.map((c) => mean(set.map((r) => r.ratings[c])).toFixed(2)).join(' | ') +
      ' |',
  );
}
out.push(
  '',
  `Facts per person (mean): all ${mean(rated.map((r) => r.counts.all)).toFixed(1)}, filter-shared ${mean(rated.map((r) => r.counts.filter)).toFixed(1)}, policy-shared ${mean(rated.map((r) => r.counts.policy)).toFixed(1)}.`,
  '',
);
writeFileSync('data/results/friend.md.new', out.join('\n'));
renameSync('data/results/friend.md.new', 'data/results/friend.md');
console.log(out.join('\n'));
