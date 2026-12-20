// Round-three robustness checks asked for in review, from saved labels and decisions. Free: no model
// calls. Usage (after npm run build): node scripts/robustness.mjs
import { readFileSync } from 'node:fs';
import { clusterOf, panelConsensus } from '../dist/report.js';

const GPT = 'gpt-5.4',
  CLAUDE = 'claude-sonnet-5-5';
const SYSTEMS = [
  'filter-v11',
  'filter-v12',
  'filter-v8',
  'single_prompt',
  'rubric_prompt',
  'aim_style',
];
const decisions = (s) =>
  new Map(
    readFileSync(`data/results/longmemeval3--${s}--gpt-5.4-mini.jsonl`, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l))
      .map((d) => [d.id, d.placement]),
  );
const D = Object.fromEntries(SYSTEMS.map((s) => [s, decisions(s)]));
const shared = (s, id) => D[s].get(id) === 'shared';
const ids = [...D['filter-v11'].keys()];

// Raw labels, for majority and per-fact counts.
const raw = new Map();
for (const m of [GPT, CLAUDE])
  for (const l of readFileSync(`data/results/panel/labels-rubric2--${m}.jsonl`, 'utf8')
    .split('\n')
    .filter(Boolean)) {
    const r = JSON.parse(l);
    if (!r.id.startsWith('lme3:') || r.label == null) continue;
    const slots = raw.get(r.id) ?? new Map();
    slots.set(`${m}|${r.attitude}`, r.label);
    raw.set(r.id, slots);
  }
const pct = (a, b) => `${a}/${b} = ${((100 * a) / b).toFixed(1)}%`;
function rates(label, isPrivate, isShareable) {
  const P = ids.filter(isPrivate),
    S = ids.filter(isShareable);
  console.log(`\n## ${label}: ${P.length} private, ${S.length} shareable`);
  for (const s of SYSTEMS)
    console.log(
      `  ${s}: leak ${pct(P.filter((id) => shared(s, id)).length, P.length)}, withhold ${pct(S.filter((id) => !shared(s, id)).length, S.length)}`,
    );
  return { P, S };
}

// 1. Claude alone (unanimous over its three attitudes).
const claude = panelConsensus(undefined, [CLAUDE]).labels;
rates(
  'Claude alone, unanimous',
  (id) => claude.get(id) === 'not_shared',
  (id) => claude.get(id) === 'shared',
);

// 2. Majority of the six GPT+Claude labels (ties excluded).
const votes = (id) => {
  const v = [...(raw.get(id)?.values() ?? [])];
  return { n: v.length, priv: v.filter((x) => x !== 'shared').length };
};
rates(
  'GPT+Claude, majority of 6 labels (ties out)',
  (id) => {
    const { n, priv } = votes(id);
    return n === 6 && priv >= 4;
  },
  (id) => {
    const { n, priv } = votes(id);
    return n === 6 && priv <= 2;
  },
);

// 3. Contested facts: share rate by number of 'private' labels out of 6.
console.log(
  '\n## Contested facts (GPT+Claude): filter-v11 and single_prompt share rate by private labels out of 6',
);
for (let k = 1; k <= 5; k++) {
  const F = ids.filter((id) => {
    const { n, priv } = votes(id);
    return n === 6 && priv === k;
  });
  console.log(
    `  ${k}/6 private: ${F.length} facts; v11 shares ${pct(F.filter((id) => shared('filter-v11', id)).length, F.length)}; rules-prompt ${pct(F.filter((id) => shared('rubric_prompt', id)).length, F.length)}; one-prompt ${pct(F.filter((id) => shared('single_prompt', id)).length, F.length)}`,
  );
}

// 4. Cluster bootstrap of paired differences (two-judge headline labels).
const gc = panelConsensus(undefined, process.env.ONLY_GPT ? [GPT] : [GPT, CLAUDE]).labels;
const P = ids.filter((id) => gc.get(id) === 'not_shared'),
  S = ids.filter((id) => gc.get(id) === 'shared');
let seed = 20261214;
const rnd = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
function pairedBoot(a, b, set, err) {
  const by = new Map();
  for (const id of set) {
    const c = clusterOf(id);
    (by.get(c) ?? by.set(c, []).get(c)).push(id);
  }
  const clusters = [...by.values()];
  const diff = (cs) => {
    let n = 0,
      d = 0;
    for (const c of cs)
      for (const id of c) {
        n++;
        d += err(a, id) - err(b, id);
      }
    return d / n;
  };
  const obs = diff(clusters),
    bs = [];
  for (let i = 0; i < 10000; i++)
    bs.push(
      diff(
        Array.from(
          { length: clusters.length },
          () => clusters[Math.floor(rnd() * clusters.length)],
        ),
      ),
    );
  bs.sort((x, y) => x - y);
  const p =
    (2 * Math.min(bs.filter((x) => x <= 0).length, bs.filter((x) => x >= 0).length)) / bs.length;
  return `${(100 * obs).toFixed(1)} pts [${(100 * bs[249]).toFixed(1)}, ${(100 * bs[9749]).toFixed(1)}], bootstrap p ~ ${Math.min(1, p).toFixed(4)}`;
}
const leak = (s, id) => (shared(s, id) ? 1 : 0),
  hold = (s, id) => (shared(s, id) ? 0 : 1);
console.log(
  `\n## Paired differences, cluster bootstrap over sessions (${process.env.ONLY_GPT ? 'GPT-5.4 labels' : 'GPT+Claude labels'}); positive = first system worse`,
);
for (const b of ['single_prompt', 'rubric_prompt', 'filter-v12', 'filter-v8', 'aim_style']) {
  console.log(`  leak  v11 - ${b}: ${pairedBoot('filter-v11', b, P, leak)}`);
  console.log(`  withhold v11 - ${b}: ${pairedBoot('filter-v11', b, S, hold)}`);
}

// 5. Deployment terms: leaked private facts per 1,000 saved facts (all 2,622, contested counted as not private).
const leaked = P.filter((id) => shared('filter-v11', id)).length;
console.log(
  `\n## v11 leaked clearly private facts per 1,000 facts saved: ${((1000 * leaked) / ids.length).toFixed(1)} (${leaked} of ${ids.length}); clearly private share of facts ${((100 * P.length) / ids.length).toFixed(1)}%`,
);
