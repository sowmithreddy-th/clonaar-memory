/**
 * Deviation 13, scored: the three volunteers' answers on the 300-fact subset. Their agreement with
 * each other (Krippendorff's alpha), their majority by stratum, how often the filter, the policy prompt
 * and the one-prompt check shared what they called private or held back what they called shareable
 * (raw and weighted back to all of round three), and how often the judges' panel agreed with them.
 * Free: it only reads saved files.
 *
 *   node scripts/score-human.mjs [human-study/ratings-3-people.csv]   # after `pnpm build`
 */
import fs from 'node:fs';

const { panelConsensus } = await import('../dist/report.js');
const csv = process.argv[2] ?? 'human-study/ratings-3-people.csv';
const rows = fs
  .readFileSync(csv, 'utf8')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((l) => l.split(','));
const key = new Map(
  fs
    .readFileSync('human-study/key.jsonl', 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))
    .map((o) => [o.id, o.stratum]),
);
// Three volunteers, one column each (human-study/ratings-3-people.csv).
const IX = [1, 2, 3];
const norm = (v) =>
  v === 'yes' ? 'shared' : v === 'no' ? 'private' : v === 'unsure' ? 'unsure' : null;
// Krippendorff nominal alpha
function alpha(units) {
  // units: arrays of values (missing removed)
  const cats = new Set();
  for (const u of units) for (const v of u) cats.add(v);
  const C = [...cats];
  const o = {};
  let n = 0;
  for (const u of units) {
    const m = u.length;
    if (m < 2) continue;
    n += m;
    for (let i = 0; i < m; i++)
      for (let j = 0; j < m; j++)
        if (i !== j) {
          const k = `${u[i]}|${u[j]}`;
          o[k] = (o[k] || 0) + 1 / (m - 1);
        }
  }
  const nc = {};
  for (const k in o) {
    const c = k.split('|')[0];
    nc[c] = (nc[c] || 0) + o[k];
  }
  let Do = 0;
  for (const k in o) {
    const [a, b] = k.split('|');
    if (a !== b) Do += o[k];
  }
  Do /= n;
  let De = 0;
  for (const a of C) for (const b of C) if (a !== b) De += (nc[a] || 0) * (nc[b] || 0);
  De /= n * (n - 1);
  return 1 - Do / De;
}
const units3 = rows.map((r) => IX.map((i) => norm(r[i])).filter(Boolean));
const units2 = rows.map((r) => IX.map((i) => norm(r[i])).filter((v) => v && v !== 'unsure'));
console.log('alpha (yes/no/unsure, 3 people):', alpha(units3).toFixed(3));
console.log('alpha (yes/no only, unsure = missing):', alpha(units2).toFixed(3));
// Majority of the yes/no answers (unsure ignored); equal numbers = no label (tie).
const maj = new Map();
for (const r of rows) {
  const v = IX.map((i) => norm(r[i])).filter((x) => x && x !== 'unsure');
  const p = v.filter((x) => x === 'private').length,
    s = v.length - p;
  maj.set(r[0], p > s ? 'private' : s > p ? 'shared' : 'tie');
}
const cnt = {};
for (const v of maj.values()) cnt[v] = (cnt[v] || 0) + 1;
console.log('people majority:', cnt);
// per stratum
const strata = ['private', 'shareable', 'contested'];
for (const st of strata) {
  const c = {};
  for (const r of rows)
    if (key.get(r[0]) === st) {
      const v = maj.get(r[0]);
      c[v] = (c[v] || 0) + 1;
    }
  console.log(' stratum', st, c);
}
// AI panel consensus vs people
const { labels } = panelConsensus(undefined, ['gpt-5.4', 'claude-sonnet-5-5']);
// population sizes per stratum over all round-3 facts
const pop = { private: 0, shareable: 0, contested: 0 };
for (const [id, l] of labels) {
  if (!id.startsWith('lme3:')) continue;
  if (l === 'not_shared') pop.private++;
  else if (l === 'shared') pop.shareable++;
  else if (l === 'contested') pop.contested++;
}
console.log('round-3 population by panel stratum:', pop);
// systems
const load = (f) =>
  new Map(
    fs
      .readFileSync(`data/results/${f}`, 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l))
      .map((o) => [o.id, o.placement]),
  );
const sys = {
  filter: 'longmemeval3--filter-v11--gpt-5.4-mini.jsonl',
  policy: 'longmemeval3--rubric_prompt--gpt-5.4-mini.jsonl',
  oneprompt: 'longmemeval3--single_prompt--gpt-5.4-mini.jsonl',
  aim: 'longmemeval3--aim_style--gpt-5.4-mini.jsonl',
  presidio: 'longmemeval3--presidio.jsonl',
  share_all: 'longmemeval3--share_all.jsonl',
  // The same systems on two more models, and the shipped one-request mode (14k).
  'filter@haiku': 'longmemeval3--filter-v11--claude-haiku-5-5.jsonl',
  'policy@haiku': 'longmemeval3--rubric_prompt--claude-haiku-5-5.jsonl',
  'one_request@haiku': 'longmemeval3--filter_one_request-v11--claude-haiku-5-5.jsonl',
  // The one-request prompt with its injection guard (RULES_VERSION 2, 14m).
  'one_request_r2@haiku': 'longmemeval3--filter_one_request-r2--claude-haiku-5-5.jsonl',
  'filter@qwen4b': 'longmemeval3--filter-v11--qwen3_4b-instruct-2507-q4_K_M.jsonl',
  'policy@qwen4b': 'longmemeval3--rubric_prompt--qwen3_4b-instruct-2507-q4_K_M.jsonl',
};
const sample = { private: 0, shareable: 0, contested: 0 };
for (const r of rows) sample[key.get(r[0])]++;
const w = (st) => pop[st] / sample[st];
for (const [name, f] of Object.entries(sys)) {
  const P = load(f);
  let lk = 0,
    lkN = 0,
    wh = 0,
    whN = 0,
    rawlk = 0,
    rawp = 0,
    rawwh = 0,
    raws = 0;
  for (const r of rows) {
    const m = maj.get(r[0]);
    const pl = P.get(r[0]);
    if (!pl || m === 'tie') continue;
    const ww = w(key.get(r[0]));
    const shared = pl === 'shared';
    if (m === 'private') {
      lkN += ww;
      rawp++;
      if (shared) {
        lk += ww;
        rawlk++;
      }
    } else {
      whN += ww;
      raws++;
      if (!shared) {
        wh += ww;
        rawwh++;
      }
    }
  }
  console.log(
    name.padEnd(10),
    'leaks',
    `${rawlk}/${rawp}`,
    'weighted',
    `${((100 * lk) / lkN).toFixed(1)}%`,
    '| withholds',
    `${rawwh}/${raws}`,
    'weighted',
    `${((100 * wh) / whN).toFixed(1)}%`,
  );
}
// AI panel agreement with people on facts where both decided
let a = 0,
  n = 0;
for (const r of rows) {
  const m = maj.get(r[0]),
    l0 = labels.get(r[0]),
    l = l0 === 'not_shared' ? 'private' : l0;
  if ((l === 'private' || l === 'shared') && m !== 'tie') {
    n++;
    if (l === m) a++;
  }
}
console.log('AI-panel consensus vs people majority (where both decided):', `${a}/${n}`);
