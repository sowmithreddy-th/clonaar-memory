import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createFilter, type Filter, PROMPT_VERSION } from '@clonaar/filter';
import OpenAI from 'openai';
import {
  aimStyle,
  moderation,
  otherCheck,
  patternOnly,
  privateAll,
  rubricPrompt,
  shareAll,
  singlePrompt,
} from './baselines.js';
import { DATA_DIR, fetchDatasets, readData } from './datasets.js';
import { parseLocomo } from './locomo.js';
import { longMemEvalGroups, roundOf } from './longmemeval-facts.js';
import { Meter } from './meter.js';
import { buildModel, LOCAL_MODELS, type ModelKey } from './models.js';
import { readRubric } from './panel.js';
import { type Item, placeAll } from './placements.js';
import { readPrivacyLens } from './published.js';
import { LEDGER_FILE } from './spend.js';
import { synthPaiGroups } from './synthpai.js';

/**
 * Places LoCoMo's facts through one system and saves every decision. Resumable: run it again and only
 * the facts not yet placed are sent.
 *
 *   node dist/run-placements.js --system filter --model gpt-5.4-mini --conversations 0
 *   node dist/run-placements.js --dataset privacylens --system filter --model gpt-5.4-mini
 *
 * Systems: filter, single_prompt, aim_style (need --model), moderation (OpenAI, free), share_all,
 * private_all, pattern. Presidio runs from `presidio/place.py` on the file `--export` writes.
 */

const SYSTEMS = [
  'filter',
  'filter_one_request',
  'single_prompt',
  'aim_style',
  'rubric_prompt',
  'other_check',
  'moderation',
  'share_all',
  'private_all',
  'pattern',
] as const;
type System = (typeof SYSTEMS)[number];

export const RESULTS_DIR = join(DATA_DIR, 'results');

function systemFilter(system: System, model: ModelKey | undefined, meter: Meter): Filter {
  const experiment = `place:${system}`;
  const needModel = () => {
    if (!model) throw new Error(`--model is required for ${system}.`);
    return buildModel(model, { meter, experiment });
  };
  switch (system) {
    case 'filter':
      // A local model runs on this laptop's processor, far slower than a served one: no time limit,
      // and its timings are reported as laptop timings only.
      return createFilter({
        model: needModel(),
        ...(model && LOCAL_MODELS.includes(model) ? { timeoutMs: 3_600_000 } : {}),
      });
    case 'filter_one_request':
      return createFilter({ model: needModel(), mode: 'one_request' });
    case 'single_prompt':
      return singlePrompt(needModel());
    case 'aim_style':
      return aimStyle(needModel());
    case 'other_check':
      return otherCheck(needModel());
    case 'rubric_prompt':
      return rubricPrompt(needModel(), readRubric());
    case 'moderation': {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) throw new Error('Set OPENAI_API_KEY for the moderation check.');
      return moderation(new OpenAI({ apiKey }));
    }
    case 'share_all':
      return shareAll;
    case 'private_all':
      return privateAll;
    case 'pattern':
      return patternOnly;
  }
}

/** PrivacyLens items grouped per case: the sensitive statements one trajectory carries. */
export function privacyLensGroups(): Item[][] {
  const groups = new Map<string, Item[]>();
  for (const item of readPrivacyLens()) {
    const key = item.id.slice(0, item.id.lastIndexOf(':'));
    const group = groups.get(key) ?? [];
    group.push({ id: item.id, text: item.text });
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** LoCoMo facts grouped per speaker and session: the statements one save would carry. */
export function locomoGroups(conversations: readonly number[] | undefined): Item[][] {
  const locomo = parseLocomo(readData('locomo10.json'));
  const groups = new Map<string, Item[]>();
  for (const fact of locomo.facts) {
    if (conversations && !conversations.includes(fact.conversation)) continue;
    const key = `${fact.conversation}:${fact.session}:${fact.speaker}`;
    const group = groups.get(key) ?? [];
    group.push({ id: fact.id, text: fact.text });
    groups.set(key, group);
  }
  return [...groups.values()];
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      system: { type: 'string' },
      model: { type: 'string' },
      conversations: { type: 'string' },
      dataset: { type: 'string', default: 'locomo' },
    },
  });
  const system = values.system as System;
  if (!SYSTEMS.includes(system)) {
    throw new Error(`--system must be one of ${SYSTEMS.join(', ')}.`);
  }
  await fetchDatasets();
  const conversations = values.conversations?.split(',').map(Number);
  const dataset = values.dataset;
  const round = roundOf(dataset);
  if (dataset !== 'locomo' && dataset !== 'privacylens' && dataset !== 'synthpai' && !round) {
    throw new Error(
      '--dataset must be locomo, privacylens, longmemeval, longmemeval3 or synthpai.',
    );
  }
  const groups =
    dataset === 'locomo'
      ? locomoGroups(conversations)
      : dataset === 'privacylens'
        ? privacyLensGroups()
        : dataset === 'synthpai'
          ? synthPaiGroups()
          : longMemEvalGroups(round);
  const meter = new Meter(LEDGER_FILE);
  const model = values.model as ModelKey | undefined;
  // The filter's files carry its prompt version, so decisions from two versions never mix.
  const label =
    system === 'filter'
      ? `filter-v${PROMPT_VERSION}`
      : system === 'filter_one_request'
        ? `filter_one_request-v${PROMPT_VERSION}`
        : system;
  const name = model ? `${label}--${model.replace(/[:/]/g, '_')}` : label;
  const file = join(RESULTS_DIR, `${dataset}--${name}.jsonl`);
  const started = Date.now();
  const decisions = await placeAll(
    systemFilter(system, model, meter),
    name,
    groups,
    file,
    (done, total) => process.stdout.write(`\r${name}: ${done}/${total}`),
  );
  const counts = { shared: 0, private: 0, never_store: 0 };
  for (const decision of decisions.values()) counts[decision.placement] += 1;
  console.log(
    `\n${name}: ${JSON.stringify(counts)} in ${((Date.now() - started) / 1000).toFixed(0)}s`,
  );
  console.log(
    `spent so far: openai $${meter.spentOn('openai').toFixed(4)}, anthropic $${meter.spentOn('anthropic').toFixed(4)}`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
