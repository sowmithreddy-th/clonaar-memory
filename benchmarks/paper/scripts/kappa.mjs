// Fleiss kappa between judges (shared vs not shared), from the saved label files. Free: no model calls.
// Usage: node scripts/kappa.mjs data/results/panel
import { readFileSync } from 'node:fs';

const dir = process.argv[2];
const load = (n) => {
  const m = new Map();
  for (const l of readFileSync(`${dir}/labels-rubric2--${n}.jsonl`, 'utf8')
    .split('\n')
    .filter(Boolean)) {
    const r = JSON.parse(l);
    if (r.label) m.set(`${r.id}|${r.attitude}`, r.label === 'shared' ? 'S' : 'N');
  }
  return m;
};
const J = {
  g: load('gpt-5.4'),
  c: load('claude-sonnet-5-5'),
  q: load('qwen3_4b-instruct-2507-q4_K_M'),
};
function fleiss(names, prefix, att) {
  const keys = [...J[names[0]].keys()].filter(
    (k) =>
      k.startsWith(prefix) && (!att || k.endsWith(`|${att}`)) && names.every((n) => J[n].has(k)),
  );
  const n = names.length;
  let Pbar = 0,
    pS = 0;
  for (const k of keys) {
    const s = names.filter((x) => J[x].get(k) === 'S').length;
    Pbar += (s * (s - 1) + (n - s) * (n - s - 1)) / (n * (n - 1));
    pS += s / n;
  }
  Pbar /= keys.length;
  pS /= keys.length;
  const Pe = pS * pS + (1 - pS) * (1 - pS);
  return { items: keys.length, kappa: ((Pbar - Pe) / (1 - Pe)).toFixed(3), agree: Pbar.toFixed(3) };
}
for (const [label, prefix] of [
  ['round3', 'lme3:'],
  ['round2', 'lme:'],
  ['locomo', 'conv-'],
]) {
  console.log(label, 'GPT+Claude all', JSON.stringify(fleiss(['g', 'c'], prefix)));
  for (const a of ['privacy_minded', 'pragmatic', 'unconcerned'])
    console.log('   ', a, JSON.stringify(fleiss(['g', 'c'], prefix, a)));
  if (label === 'round3')
    console.log(label, '3 judges all', JSON.stringify(fleiss(['g', 'c', 'q'], prefix)));
}
