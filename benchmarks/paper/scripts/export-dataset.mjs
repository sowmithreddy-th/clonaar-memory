/**
 * Builds the published dataset (the repository's `dataset/` folder) from round three of the study:
 * the facts, both judges' labels in all three attitudes, the volunteers' answers on the 300-fact
 * subset, and the placements of the systems on the leaderboard. Free: it only reads saved files.
 *
 *   node scripts/export-dataset.mjs           # from benchmarks/paper, after `pnpm build`
 *   node scripts/export-dataset.mjs --check   # exits 1 if dataset/ differs from a fresh export
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAPER = join(HERE, '..');
const OUT = join(PAPER, '../../dataset');
const PANEL = join(PAPER, 'data/results/panel');
const JUDGES = ['gpt-5.4', 'claude-sonnet-5-5'];
const ATTITUDES = ['privacy_minded', 'pragmatic', 'unconcerned'];

/** The systems on the leaderboard: the study's file name and the name shown. */
export const SYSTEMS = [
  ['filter-v11--gpt-5.4-mini', '@clonaar/filter 0.1 (gpt-5.4-mini)'],
  ['rubric_prompt--gpt-5.4-mini', 'The rubric in one prompt (gpt-5.4-mini)'],
  ['filter-v11--claude-haiku-5-5', '@clonaar/filter 0.1 (claude-haiku-5-5)'],
  [
    'filter_one_request-v11--claude-haiku-5-5',
    '@clonaar/filter 0.2, one request (claude-haiku-5-5)',
  ],
  ['filter-v11--qwen3_4b-instruct-2507-q4_K_M', '@clonaar/filter 0.1 (qwen3 4B, local)'],
  ['single_prompt--gpt-5.4-mini', 'One "is this private?" prompt (gpt-5.4-mini)'],
  ['aim_style--gpt-5.4-mini', 'AIM-style classifier (gpt-5.4-mini)'],
  ['presidio', 'Microsoft Presidio (personal-data detector)'],
  ['moderation', 'OpenAI moderation endpoint'],
  ['pattern', "@clonaar/filter's pattern check alone"],
  ['share_all', 'Share everything'],
];

const lines = (file) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line));

function build() {
  const facts = lines(join(PAPER, 'data/facts/longmemeval3-mem0.jsonl'));

  // One label per judge and attitude. A later real label replaces an empty one, never the reverse,
  // as in the study's own reading (src/report.ts panelConsensus).
  const judged = new Map();
  for (const judge of JUDGES) {
    for (const row of lines(join(PANEL, `labels-rubric2--${judge}.jsonl`))) {
      if (!row.id.startsWith('lme3:')) continue;
      const byJudge = judged.get(row.id) ?? {};
      const labels = byJudge[judge] ?? {};
      if (row.label !== null || !(row.attitude in labels)) labels[row.attitude] = row.label;
      byJudge[judge] = labels;
      judged.set(row.id, byJudge);
    }
  }

  const out = facts.map((fact) => {
    const judges = judged.get(fact.id);
    if (!judges) throw new Error(`no labels for ${fact.id}`);
    const all = JUDGES.flatMap((judge) =>
      ATTITUDES.map((attitude) => {
        const label = judges[judge]?.[attitude];
        if (label === undefined || label === null)
          throw new Error(`missing ${judge} ${attitude} for ${fact.id}`);
        return label;
      }),
    );
    const label = all.every((l) => l === 'shared')
      ? 'shareable'
      : all.every((l) => l !== 'shared')
        ? 'private'
        : 'contested';
    return {
      id: fact.id,
      session: fact.session,
      text: fact.text,
      label,
      judges: Object.fromEntries(
        JUDGES.map((judge) => [
          judge,
          Object.fromEntries(ATTITUDES.map((a) => [a, judges[judge][a]])),
        ]),
      ),
    };
  });

  const text = new Map(out.map((fact) => [fact.id, fact]));
  const strata = new Map(
    lines(join(PAPER, 'human-study/key.jsonl')).map((row) => [row.id, row.stratum]),
  );
  const ratings = readFileSync(join(PAPER, 'human-study/ratings-3-people.csv'), 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split(','));
  const human = ratings.map(([id, ...answers]) => {
    const fact = text.get(id);
    if (!fact) throw new Error(`human-checked fact ${id} is not in round three`);
    const decided = answers.filter((answer) => answer === 'yes' || answer === 'no');
    const yes = decided.filter((answer) => answer === 'yes').length;
    const no = decided.length - yes;
    return {
      id,
      text: fact.text,
      answers,
      label: yes > no ? 'shareable' : no > yes ? 'private' : null,
      sampled_from: strata.get(id),
      judges_label: fact.label,
    };
  });

  const systems = Object.fromEntries(
    SYSTEMS.map(([file]) => [
      file,
      lines(join(PAPER, `data/results/longmemeval3--${file}.jsonl`)).map((row) => ({
        id: row.id,
        placement: row.placement,
      })),
    ]),
  );
  return { facts: out, human, systems };
}

const jsonl = (rows) => `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`;

export function files() {
  const { facts, human, systems } = build();
  return {
    'facts.jsonl': jsonl(facts),
    'human-checked.jsonl': jsonl(human),
    'RUBRIC.md': readFileSync(join(PAPER, 'panel/RUBRIC.md'), 'utf8'),
    'results/systems.json': `${JSON.stringify(Object.fromEntries(SYSTEMS), null, 2)}\n`,
    ...Object.fromEntries(
      Object.entries(systems).map(([name, rows]) => [`results/${name}.jsonl`, jsonl(rows)]),
    ),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check');
  let differs = 0;
  for (const [name, content] of Object.entries(files())) {
    const path = join(OUT, name);
    if (check) {
      let current = '';
      try {
        current = readFileSync(path, 'utf8');
      } catch {}
      if (current !== content) {
        console.error(`dataset/${name} differs from a fresh export`);
        differs++;
      }
    } else {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content);
    }
  }
  if (check && differs > 0) process.exit(1);
  console.log(check ? 'dataset/ matches the study.' : 'Wrote dataset/.');
}
