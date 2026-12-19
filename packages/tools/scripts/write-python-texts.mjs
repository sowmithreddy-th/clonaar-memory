// Writes the tool texts into the Python package, so Python apps offer exactly the words these tools
// were tested with. Run after changing a text (src/texts.ts, src/schemas.ts or src/answering.ts):
//
//   pnpm --filter @clonaar/tools build && node packages/tools/scripts/write-python-texts.mjs
//
// src/python-texts.test.ts fails while the two differ.
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pythonTexts } from '../dist/python-texts.js';

const target = fileURLToPath(
  new URL('../../../python/src/clonaar_memory/tools/texts.json', import.meta.url),
);
mkdirSync(dirname(target), { recursive: true });
writeFileSync(`${target}.new`, pythonTexts());
renameSync(`${target}.new`, target);
console.log('Wrote python/src/clonaar_memory/tools/texts.json');
