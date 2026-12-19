import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { pythonTexts } from './python-texts.js';

it('gives the Python tools the same texts as these', () => {
  const python = readFileSync(
    new URL('../../../python/src/clonaar_memory/tools/texts.json', import.meta.url),
    'utf8',
  );
  // If this fails, run: pnpm --filter @clonaar/tools build && node packages/tools/scripts/write-python-texts.mjs
  expect(python).toBe(pythonTexts());
});
