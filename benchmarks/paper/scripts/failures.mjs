// Deviation 12e: what happens to leaks and withholds when model checks fail, from round three's saved
// verdicts (no model calls). Usage (after npm run build): node scripts/failures.mjs
import { readFileSync } from 'node:fs';
import { panelConsensus } from '../dist/report.js';

const rows = (s) =>
  new Map(
    readFileSync(`data/results/longmemeval3--${s}--gpt-5.4-mini.jsonl`, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l))
      .map((d) => [d.id, d]),
  );
const filter = rows('filter-v11'),
  policy = rows('rubric_prompt');
const labels = panelConsensus(undefined, ['gpt-5.4', 'claude-sonnet-5-5']).labels;
const P = [...filter.keys()].filter((id) => labels.get(id) === 'not_shared');
const S = [...filter.keys()].filter((id) => labels.get(id) === 'shared');

// Which check held each fact. never_store is counted as the sensitivity check's (it can fail too).
const holds = (id) => {
  const reasons = filter.get(id).reasons;
  return {
    sens: reasons.some((r) => ['sensitive_category', 'unsure', 'never_store'].includes(r.kind)),
    share: reasons.some((r) => r.kind === 'kept_private'),
  };
};
// Probability each system shares a fact when every model call fails independently with probability p.
const share = {
  'filter, fail-closed': (id, p) => {
    const h = holds(id);
    return h.sens || h.share ? 0 : (1 - p) ** 2;
  },
  'filter, fail-open': (id, p) => {
    const h = holds(id);
    return (h.sens ? p : 1) * (h.share ? p : 1);
  },
  'policy prompt, fail-closed': (id, p) => (policy.get(id).placement === 'shared' ? 1 - p : 0),
  'policy prompt, fail-open': (id, p) => (policy.get(id).placement === 'shared' ? 1 : p),
};
let seed = 20261215;
const rnd = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const draws = (f, set, p, wantShared) => {
  const out = [];
  for (let i = 0; i < 1000; i++) {
    let n = 0;
    for (const id of set) {
      const s = rnd() < f(id, p);
      if (s === wantShared) n++;
    }
    out.push(n);
  }
  out.sort((a, b) => a - b);
  return `${out[25]}–${out[974]}`;
};
console.log(
  `Round three, two-judge labels: ${P.length} clearly private, ${S.length} clearly shareable.`,
);
console.log(
  'Expected leaks (of private) and withholds (of shareable); 95% range of 1,000 seeded draws in brackets.\n',
);
for (const p of [0, 0.01, 0.05, 0.2]) {
  console.log(`p = ${p}`);
  for (const [name, f] of Object.entries(share)) {
    const leaks = P.reduce((a, id) => a + f(id, p), 0),
      withholds = S.reduce((a, id) => a + 1 - f(id, p), 0);
    console.log(
      `  ${name.padEnd(28)} leaks ${leaks.toFixed(1)} [${draws(f, P, p, true)}]  withholds ${withholds.toFixed(1)} [${draws(f, S, p, false)}]`,
    );
  }
}
