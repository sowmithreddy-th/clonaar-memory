// Publishes each npm package whose current version is not on the registry yet, so it is safe to run
// again after a failure. With --check it only reports, as `needed=true|false` for GitHub Actions.
// Used by .github/workflows/release.yml.
//
// Publishing uses npm's trusted publishing, with provenance and no token. npm cannot do that for a
// package's very first version; see docs/releasing.md for that one-time step.

import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { packPackage, publishedPackages } from './packages.mjs';

const checkOnly = process.argv.includes('--check');
const shell = process.platform === 'win32';

function isPublished({ name, version }) {
  try {
    execFileSync('npm', ['view', `${name}@${version}`, 'version'], { stdio: 'pipe', shell });
    return true;
  } catch (error) {
    if (String(error.stderr).includes('E404')) {
      return false;
    }
    throw error;
  }
}

function output(line) {
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `${line}\n`);
  }
}

const missing = publishedPackages().filter((pkg) => !isPublished(pkg));
for (const pkg of missing) {
  console.log(`${pkg.name}@${pkg.version} is not published yet.`);
}

if (checkOnly) {
  output(`needed=${missing.length > 0}`);
} else {
  // Each package is packed by pnpm first (packPackage), so its workspace: versions are real ones,
  // and npm publishes that file.
  const out = mkdtempSync(path.join(tmpdir(), 'clonaar-memory-publish-'));
  for (const pkg of missing) {
    console.log(`Publishing ${pkg.name}@${pkg.version}.`);
    const { tarball } = packPackage(pkg, out);
    execFileSync('npm', ['publish', tarball, '--provenance', '--access', 'public'], {
      stdio: 'inherit',
      shell,
    });
  }
}
if (missing.length === 0) {
  console.log('Every npm package is already published.');
}
