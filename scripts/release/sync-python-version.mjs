// The Python package holds the same filter as @clonaar/filter, so it carries the same version.
// Run by `pnpm version-packages` after Changesets has set the new versions.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');

const { version } = JSON.parse(read('packages/filter/package.json'));

/** Replaces exactly one match of `pattern` in `file`, or fails. */
function setVersion(file, pattern) {
  const text = read(file);
  const matches = text.match(new RegExp(pattern.source, 'gm')) ?? [];
  if (matches.length !== 1) {
    throw new Error(`Expected one version line in ${file}, found ${matches.length}.`);
  }
  writeFileSync(
    path.join(root, file),
    text.replace(pattern, (_, before) => `${before}${version}"`),
  );
}

setVersion('python/pyproject.toml', /^(version = ")[^"]+"/m);
setVersion('python/uv.lock', /(name = "clonaar-memory"\nversion = ")[^"]+"/m);
console.log(`The Python package is now version ${version}.`);
