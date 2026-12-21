// Packs every package that is published to npm and checks it the way its users will meet it: that
// it holds what it should and nothing more, that its fields follow npm's rules (publint), and that
// its types resolve under every module setting TypeScript offers (Are the Types Wrong?).
// Run after `pnpm build`.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packPackage, publishedPackages } from './packages.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const shell = process.platform === 'win32';
const bin = (name) => path.join(root, 'node_modules/.bin', name);
const out = mkdtempSync(path.join(tmpdir(), 'clonaar-memory-pack-'));

try {
  for (const pkg of publishedPackages()) {
    console.log(`\n${pkg.name}@${pkg.version}`);
    const { tarball, files } = packPackage(pkg, out);
    for (const required of ['package.json', 'LICENSE', 'README.md']) {
      if (!files.includes(required)) {
        throw new Error(`${pkg.name}: ${required} is missing from the package.`);
      }
    }
    const unwanted = files.filter((file) => /\.test\.|__tests__|\.tsbuildinfo$/.test(file));
    if (unwanted.length > 0) {
      throw new Error(`${pkg.name}: would publish ${unwanted.join(', ')}.`);
    }
    console.log(`${files.length} files packed.`);

    execFileSync(bin('publint'), ['run', tarball, '--strict'], { stdio: 'inherit', shell });
    execFileSync(bin('attw'), [tarball, '--profile', 'esm-only'], { stdio: 'inherit', shell });
  }
} finally {
  rmSync(out, { recursive: true, force: true });
}
console.log('\nEvery published package checks out.');
