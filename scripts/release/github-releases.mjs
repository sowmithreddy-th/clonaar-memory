// Creates a GitHub release, with its tag, for each released package that does not have one for
// its current version yet. The notes come from the package's changelog. Safe to run again.
// Needs the GitHub CLI and GH_TOKEN; used by .github/workflows/release.yml.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const target = process.env.GITHUB_SHA ?? 'main';

/** The changelog's section for `version`, without its heading. */
function changes(dir, version) {
  const changelog = read(`${dir}/CHANGELOG.md`);
  const start = changelog.indexOf(`\n## ${version}\n`);
  if (start === -1) {
    throw new Error(`${dir}/CHANGELOG.md has no section for ${version}.`);
  }
  const body = changelog.slice(start + `\n## ${version}\n`.length);
  const end = body.search(/\n## /);
  return (end === -1 ? body : body.slice(0, end)).trim();
}

const version = (dir) => JSON.parse(read(`${dir}/package.json`)).version;
const pythonVersion = read('python/pyproject.toml').match(/^version = "([^"]+)"/m)[1];

const releases = [
  {
    tag: `@clonaar/filter@${version('packages/filter')}`,
    notes: [
      changes('packages/filter', version('packages/filter')),
      '### Install',
      `\`\`\`sh\nnpm install @clonaar/filter@${version('packages/filter')}\n\`\`\``,
    ],
  },
  {
    tag: `@clonaar/tools@${version('packages/tools')}`,
    notes: [
      changes('packages/tools', version('packages/tools')),
      '### Install',
      `\`\`\`sh\nnpm install @clonaar/tools@${version('packages/tools')} @clonaar/filter\n\`\`\``,
    ],
  },
  {
    // The latest release, so releases/latest/download/clonaar-memory.mcpb is always the newest
    // bundle. It moves with every release, as it depends on the filter and the tools.
    tag: `@clonaar/mcp@${version('packages/mcp')}`,
    latest: true,
    assets: ['dist-mcpb/clonaar-memory.mcpb'],
    notes: [
      changes('packages/mcp', version('packages/mcp')),
      '### Install',
      `Claude Code:\n\n\`\`\`sh\nclaude mcp add clonaar -- npx -y @clonaar/mcp@${version('packages/mcp')}\n\`\`\``,
      'Claude Desktop: download `clonaar-memory.mcpb` below and open it.',
    ],
  },
  {
    tag: `clonaar-memory@${pythonVersion}`,
    notes: [
      `The Python package: the filter and the memory tools, matching \`@clonaar/filter\` ${pythonVersion}.`,
      changes('packages/filter', pythonVersion),
      '### Install',
      `\`\`\`sh\npip install clonaar-memory==${pythonVersion}\n\`\`\``,
    ],
  },
];

const gh = (args, options = {}) => execFileSync('gh', args, { encoding: 'utf8', ...options });
const notesDir = mkdtempSync(path.join(tmpdir(), 'clonaar-memory-notes-'));

if (process.argv.includes('--dry-run')) {
  for (const release of releases) {
    console.log(
      `=== ${release.tag}${release.latest ? ' (latest)' : ''}\n\n${release.notes.join('\n\n')}\n`,
    );
  }
  process.exit(0);
}

for (const release of releases) {
  try {
    gh(['release', 'view', release.tag], { stdio: 'pipe' });
    console.log(`${release.tag} already has a release.`);
    continue;
  } catch {
    // No release for this tag yet.
  }
  const notes = path.join(notesDir, 'notes.md');
  writeFileSync(notes, `${release.notes.join('\n\n')}\n`);
  gh(
    [
      'release',
      'create',
      release.tag,
      '--title',
      release.tag,
      '--target',
      target,
      '--notes-file',
      notes,
      `--latest=${release.latest === true}`,
      ...(release.assets ?? []).map((asset) => path.join(root, asset)),
    ],
    { stdio: 'inherit' },
  );
}
