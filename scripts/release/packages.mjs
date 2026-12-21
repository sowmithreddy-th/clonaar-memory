// The workspace packages that are published to npm: every one not marked private.

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export function publishedPackages() {
  const dir = path.join(root, 'packages');
  return readdirSync(dir)
    .map((name) => {
      const pkgDir = path.join(dir, name);
      const manifest = JSON.parse(readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
      return {
        name: manifest.name,
        version: manifest.version,
        private: manifest.private,
        dir: pkgDir,
      };
    })
    .filter((pkg) => !pkg.private);
}

/**
 * Packs a package the way it is published and returns the tarball's path, its file list and the
 * package.json inside it. pnpm packs it, because pnpm turns `workspace:` versions into the real
 * ones; `npm publish` from the package folder sent `"@clonaar/filter": "workspace:*"` to npm in
 * 0.2.0, which nobody could install.
 */
export function packPackage(pkg, out) {
  const shell = process.platform === 'win32';
  const before = new Set(readdirSync(out));
  execFileSync('pnpm', ['pack', '--pack-destination', out], { cwd: pkg.dir, stdio: 'pipe', shell });
  const made = readdirSync(out).filter((file) => file.endsWith('.tgz') && !before.has(file));
  if (made.length !== 1) {
    throw new Error(`${pkg.name}: expected one packed file, found ${made.join(', ') || 'none'}.`);
  }
  const [filename] = made;
  // tar runs inside `out` with a bare file name: GNU tar reads "C:" in a Windows path as a host.
  const tar = (args) =>
    execFileSync('tar', [...args, filename], { cwd: out, encoding: 'utf8', shell });
  const files = tar(['-tzf'])
    .split(/\r?\n/)
    .filter(Boolean)
    .map((file) => file.replace(/^package\//, ''));
  const manifest = JSON.parse(
    execFileSync('tar', ['-xzOf', filename, 'package/package.json'], {
      cwd: out,
      encoding: 'utf8',
      shell,
    }),
  );
  const unresolved = ['dependencies', 'peerDependencies', 'optionalDependencies']
    .flatMap((field) => Object.entries(manifest[field] ?? {}))
    .filter(([, range]) => String(range).startsWith('workspace:'))
    .map(([name, range]) => `${name}@${range}`);
  if (unresolved.length > 0) {
    throw new Error(`${pkg.name}: the packed package.json still has ${unresolved.join(', ')}.`);
  }
  return { tarball: path.join(out, filename), files, manifest };
}
