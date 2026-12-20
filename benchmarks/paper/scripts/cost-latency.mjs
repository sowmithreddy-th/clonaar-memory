// Cost per 1,000 facts and request latency for each placement system, from the spending ledger and the
// saved decisions. Free: no model calls. Usage: node scripts/cost-latency.mjs
import { readdirSync, readFileSync } from 'node:fs';

const ledger = readFileSync('data/spend.jsonl', 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));
const facts = (prefix) =>
  readdirSync('data/results')
    .filter((f) => f.endsWith('--gpt-5.4-mini.jsonl') && f.split('--')[1].startsWith(prefix))
    .reduce(
      (n, f) => n + readFileSync(`data/results/${f}`, 'utf8').split('\n').filter(Boolean).length,
      0,
    );
const q = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};
for (const [system, prefix] of [
  ['filter', 'filter-'],
  ['single_prompt', 'single_prompt'],
  ['rubric_prompt', 'rubric_prompt'],
  ['aim_style', 'aim_style'],
]) {
  const rows = ledger.filter(
    (r) =>
      r.experiment.split(/[:#]/).slice(0, 2).join(':') === `place:${system}` ||
      r.experiment.startsWith(`place:${system}:`) ||
      r.experiment === `place:${system}`,
  );
  const usd = rows.reduce((s, r) => s + r.usd, 0),
    n = facts(prefix),
    ms = rows.map((r) => r.ms);
  console.log(
    `${system}: ${rows.length} requests, ${n} facts placed, $${usd.toFixed(2)} total, $${((1000 * usd) / n).toFixed(3)} per 1,000 facts, request latency p50 ${(q(ms, 0.5) / 1000).toFixed(1)} s p95 ${(q(ms, 0.95) / 1000).toFixed(1)} s, mean input tokens ${Math.round(rows.reduce((s, r) => s + r.inputTokens, 0) / rows.length)}`,
  );
}
