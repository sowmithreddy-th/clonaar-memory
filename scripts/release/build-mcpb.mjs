// Builds clonaar-memory.mcpb, the one-click Claude Desktop bundle of @clonaar/mcp: the package with
// its dependencies in a flat node_modules (a zip cannot carry pnpm's links), and a manifest.
// Writes dist-mcpb/clonaar-memory.mcpb at the root of the repository.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const shell = process.platform === 'win32';
const pkg = JSON.parse(readFileSync(path.join(root, 'packages/mcp/package.json'), 'utf8'));
const work = mkdtempSync(path.join(tmpdir(), 'clonaar-mcpb-'));
const bundle = path.join(work, 'bundle');
const outDir = path.join(root, 'dist-mcpb');
const out = path.join(outDir, 'clonaar-memory.mcpb');

const key = (title) => ({
  type: 'string',
  title,
  description: `Optional. Places each fact with ${title.split(' ')[0]}. With no key, a running Ollama is used; with neither, secrets are still refused and every fact is kept private.`,
  sensitive: true,
  required: false,
});

const manifest = {
  manifest_version: '0.3',
  name: 'clonaar-memory',
  display_name: 'Clonaar Memory',
  version: pkg.version,
  description:
    'One private memory for every AI app. A privacy filter places each fact; secrets are never stored.',
  long_description:
    'Saves what you tell Claude about yourself in a file on your computer, after a privacy filter places each fact shared or private. Friends can send you the facts they chose to share, as a file, and Claude can then ask about them.',
  author: { name: 'Sowmith Reddy', url: 'https://github.com/sowmithreddy-th' },
  repository: { type: 'git', url: 'https://github.com/sowmithreddy-th/clonaar-memory.git' },
  homepage: 'https://github.com/sowmithreddy-th/clonaar-memory/tree/main/packages/mcp#readme',
  license: 'Apache-2.0',
  keywords: ['memory', 'privacy', 'sqlite'],
  server: {
    type: 'node',
    entry_point: 'dist/bin.js',
    // ${...} here is the bundle format's own placeholder, filled in by Claude Desktop.
    mcp_config: {
      command: 'node',
      // biome-ignore lint/suspicious/noTemplateCurlyInString: a placeholder for Claude Desktop.
      args: ['${__dirname}/dist/bin.js'],
      env: {
        // biome-ignore lint/suspicious/noTemplateCurlyInString: a placeholder for Claude Desktop.
        OPENAI_API_KEY: '${user_config.openai_api_key}',
        // biome-ignore lint/suspicious/noTemplateCurlyInString: a placeholder for Claude Desktop.
        ANTHROPIC_API_KEY: '${user_config.anthropic_api_key}',
      },
    },
  },
  user_config: {
    openai_api_key: key('OpenAI API key'),
    anthropic_api_key: key('Anthropic API key'),
  },
  tools: [
    {
      name: 'save_memories',
      description: 'Saves facts you share about yourself, placed by the filter.',
    },
    { name: 'recall_my_memories', description: 'Reads your facts that bear on a question.' },
    { name: 'list_my_memories', description: 'Lists what is kept, and where.' },
    {
      name: 'ask_about_people',
      description: 'Reads what friends shared. Appears once a friend is added.',
    },
    {
      name: 'list_people',
      description: 'Lists whose facts you can ask about. Appears with friends.',
    },
  ],
  tools_generated: true,
  compatibility: { runtimes: { node: '>=22.13.0' } },
};

try {
  // Compile first: a bundle of an old build is the easiest mistake to make here.
  execFileSync('pnpm', ['exec', 'tsc', '--build', 'packages/mcp'], {
    cwd: root,
    stdio: 'inherit',
    shell,
  });
  execFileSync(
    'pnpm',
    [
      '--filter',
      '@clonaar/mcp',
      'deploy',
      '--prod',
      '--legacy',
      '--config.node-linker=hoisted',
      bundle,
    ],
    { cwd: root, stdio: 'inherit', shell },
  );
  writeFileSync(path.join(bundle, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  mkdirSync(outDir, { recursive: true });
  rmSync(out, { force: true });
  const mcpb = ['--yes', '@anthropic-ai/mcpb@2.1.2'];
  execFileSync('npx', [...mcpb, 'validate', path.join(bundle, 'manifest.json')], {
    stdio: 'inherit',
    shell,
  });
  execFileSync('npx', [...mcpb, 'pack', bundle, out], { stdio: 'inherit', shell });
  console.log(`\nWrote ${path.relative(root, out)}.`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
