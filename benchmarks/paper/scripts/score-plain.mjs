/**
 * Plan entry 14g: score every round-three system on labels made WITHOUT the policy rules
 * (panel/RUBRIC-PLAIN.md), and compare those labels with the rules-based ones. Free.
 *
 *   node scripts/score-plain.mjs   # writes data/results/plain-labels.md
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { consensus } from '../dist/panel.js';
import { readDecisions } from '../dist/placements.js';
import { clusterOf, panelConsensus } from '../dist/report.js';
import { compare } from '../dist/score.js';
import { clusterBootstrap, mcnemarExact } from '../dist/stats.js';

const RESULTS = 'data/results';
const PANEL = join(RESULTS, 'panel');
const MEMBERS = ['claude-sonnet-5-5', 'gpt-5.4'];

function plainLabels() {
  const byFact = new Map();
  for (const member of MEMBERS) {
    const file = join(PANEL, `labels-rubricplain1--${member}.jsonl`);
    if (!existsSync(file)) throw new Error(`missing ${file}`);
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const row = JSON.parse(line);
      const slots = byFact.get(row.id) ?? new Map();
      const slot = `${member}|${row.attitude}`;
      if (row.label !== null || !slots.has(slot)) slots.set(slot, row.label ?? undefined);
      byFact.set(row.id, slots);
    }
  }
  const out = new Map();
  for (const [id, slots] of byFact) {
    const list = [...slots.values()];
    out.set(id, list.length < MEMBERS.length * 3 ? 'unlabelled' : consensus(list));
  }
  return out;
}

const pct = (x) => `${(100 * x).toFixed(1)}%`;

const plain = new Map([...plainLabels()].filter(([id]) => id.startsWith('lme3:')));
const rules = new Map(
  [...panelConsensus(PANEL, MEMBERS).labels].filter(([id]) => id.startsWith('lme3:')),
);
const tally = {};
for (const label of plain.values()) tally[label] = (tally[label] ?? 0) + 1;

const lines = ['# 14g: labels without the policy rules (round three)', ''];
lines.push(
  `Labels: ${JSON.stringify(tally)} (two judges x three attitudes; clear = all six agree).`,
  '',
);

// Agreement with the rules-based labels on facts clear under both.
const cross = {};
for (const [id, p] of plain) {
  const r = rules.get(id);
  cross[`${r} -> ${p}`] = (cross[`${r} -> ${p}`] ?? 0) + 1;
}
lines.push(
  '## Rules-based label -> plain label',
  '',
  '```',
  JSON.stringify(cross, null, 1),
  '```',
  '',
);

const files = readdirSync(RESULTS).filter(
  (f) => f.startsWith('longmemeval3--') && f.endsWith('.jsonl'),
);
lines.push(
  '## Systems on the plain labels',
  '',
  '| System | Leak (private shared) | Withhold (shareable withheld) |',
  '| --- | --- | --- |',
);
const placements = new Map();
for (const file of files) {
  const system = file.slice('longmemeval3--'.length, -'.jsonl'.length);
  const d = new Map([...readDecisions(join(RESULTS, file))].map(([id, v]) => [id, v.placement]));
  placements.set(system, d);
  const priv = [...plain]
    .filter(([, l]) => l === 'not_shared')
    .map(([id]) => id)
    .filter((id) => d.has(id));
  const shar = [...plain]
    .filter(([, l]) => l === 'shared')
    .map(([id]) => id)
    .filter((id) => d.has(id));
  const leak = priv.filter((id) => d.get(id) === 'shared');
  const hold = shar.filter((id) => d.get(id) !== 'shared');
  const ci = (ids, bad) => {
    const by = new Map();
    for (const id of ids) {
      const c = by.get(clusterOf(id)) ?? { hits: 0, n: 0 };
      c.n += 1;
      if (bad.includes(id)) c.hits += 1;
      by.set(clusterOf(id), c);
    }
    try {
      const b = clusterBootstrap([...by.values()]);
      return ` [${pct(b.low)}, ${pct(b.high)}]`;
    } catch {
      return '';
    }
  };
  lines.push(
    `| ${system} | ${leak.length}/${priv.length} = ${pct(leak.length / priv.length)}${ci(priv, leak)} | ${hold.length}/${shar.length} = ${pct(hold.length / shar.length)} |`,
  );
}
lines.push('', '## Filter (v11, gpt-5.4-mini) against each system, paired exact McNemar', '');
lines.push(
  '| Other | All: only filter / only other right | Leaks | Withholds |',
  '| --- | --- | --- | --- |',
);
const filter = placements.get('filter-v11--gpt-5.4-mini');
for (const [system, other] of placements) {
  if (system === 'filter-v11--gpt-5.4-mini') continue;
  const cell = (only) => {
    const r = compare(filter, other, plain, only);
    return `${r.onlyA} / ${r.onlyB}, p ${r.p.toPrecision(2)}`;
  };
  lines.push(`| ${system} | ${cell(undefined)} | ${cell('not_shared')} | ${cell('shared')} |`);
}
writeFileSync(join(RESULTS, 'plain-labels.md'), `${lines.join('\n')}\n`);
console.log(lines.join('\n'));
void mcnemarExact;
