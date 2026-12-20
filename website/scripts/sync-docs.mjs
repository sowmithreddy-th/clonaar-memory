// Copies the repository's reference documents into the site before every build, so the site and the
// repository can never disagree. Edit the source files, never the copies: the copies are not
// committed.
//
// Links are rewritten: one to another copied document becomes a link within the site, and one to any
// other file in the repository goes to that file on GitHub.

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPOSITORY = 'https://github.com/sowmithreddy-th/clonaar-memory';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const content = path.join(root, 'website/src/content/docs');

/** Each copied document: its source in the repository and its page on the site. */
export const SOURCES = [
  {
    from: 'packages/filter/README.md',
    to: 'reference/filter',
    title: 'Privacy filter',
    description:
      'Use @clonaar/filter in your own app: placements, models, options and how a fact is placed.',
  },
  {
    from: 'packages/tools/README.md',
    to: 'reference/tools',
    title: 'Memory tools',
    description:
      'Use @clonaar/tools: save, recall and ask-about-people tools over your own storage, for every provider and MCP.',
  },
  {
    from: 'packages/mcp/README.md',
    to: 'reference/mcp',
    title: 'MCP server',
    description:
      'Use @clonaar/mcp: one private memory for Claude, Cursor and any MCP app, in a file on your computer.',
  },
  {
    from: 'python/README.md',
    to: 'reference/python',
    title: 'Python',
    description: 'The same filter and memory tools in Python: pip install clonaar-memory.',
  },
  {
    from: 'benchmarks/placement/README.md',
    to: 'research/placement-benchmark',
    title: 'Placement benchmark',
    description: 'How well a model places invented statements as shared, private or never stored.',
  },
  {
    from: 'dataset/README.md',
    to: 'research/dataset',
    title: 'Memory Sharing Benchmark',
    description:
      'A privacy benchmark for AI and agent memory: 2,622 memory facts about people labelled shareable or private, a human-checked subset, a leaderboard and a scorer.',
  },
  {
    from: 'benchmarks/leak/README.md',
    to: 'research/leak-benchmark',
    title: 'Leak benchmark',
    description:
      'Whether tricky wording or planted instructions make the filter share what is private.',
  },
  {
    from: 'benchmarks/tools/README.md',
    to: 'research/tool-evals',
    title: 'Tool-calling evals',
    description:
      'Whether a model calls the memory tools when it should, and only then, measured on your own model.',
  },
  {
    from: 'docs/releasing.md',
    to: 'project/releasing',
    title: 'Releasing',
    description: 'How Clonaar Memory is released, and the one-time setup before the first release.',
  },
  {
    from: 'docs/roadmap.md',
    to: 'project/roadmap',
    title: 'Roadmap',
    description: 'The milestones Clonaar Memory is built in, and where it stands.',
  },
];

/** Repository paths that have a hand-written page on the site. */
const PAGES = {
  'README.md': '',
  'docs/report': 'research/technical-report',
  'docs/report/README.md': 'research/technical-report',
  'SECURITY.md': 'research/security-model',
  LICENSE: 'project/license',
};

const routes = new Map([
  ...SOURCES.map((source) => [source.from, source.to]),
  // A folder whose README is copied leads to that page.
  ...SOURCES.filter((source) => source.from.endsWith('/README.md')).map((source) => [
    path.posix.dirname(source.from),
    source.to,
  ]),
  ...Object.entries(PAGES),
]);

/** A link from the page at `fromRoute` to whatever `target` names, as written in `sourceFile`. */
function rewrite(target, sourceFile, fromRoute) {
  if (/^([a-z][a-z0-9+.-]*:|#|\/)/i.test(target)) {
    return target;
  }
  const [file, anchor] = target.split('#');
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(sourceFile), file));
  const hash = anchor === undefined ? '' : `#${anchor}`;
  const route = routes.get(resolved) ?? routes.get(resolved.replace(/\/$/, ''));
  if (route !== undefined) {
    const relative = path.posix.relative(fromRoute, route);
    return `${relative === '' ? '.' : relative}/${hash}`;
  }
  const absolute = path.join(root, resolved);
  if (!existsSync(absolute)) {
    throw new Error(`${sourceFile} links to ${target}, which does not exist.`);
  }
  const kind = statSync(absolute).isDirectory() ? 'tree' : 'blob';
  return `${REPOSITORY}/${kind}/main/${resolved}${hash}`;
}

function convert(source) {
  let lines = readFileSync(path.join(root, source.from), 'utf8').split('\n');
  // A dataset card opens with Hugging Face's metadata block; the site has its own front matter.
  if (lines[0] === '---') {
    lines = lines.slice(lines.indexOf('---', 1) + 1);
  }
  const out = [];
  let inFence = false;
  let started = false;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
    }
    // The page title comes from the front matter, and the repository's "part of Clonaar Memory" and
    // "under development" notes only make sense on GitHub.
    if (!inFence && /^> (Part of|Under development)/.test(line)) {
      continue;
    }
    if (!started) {
      if (/^# /.test(line) || line.trim() === '') {
        continue;
      }
      started = true;
    }
    out.push(
      inFence
        ? line
        : line.replace(
            /\]\(([^)\s]+)\)/g,
            (_, target) => `](${rewrite(target, source.from, source.to)})`,
          ),
    );
  }
  const front = [
    '---',
    `title: ${JSON.stringify(source.title)}`,
    `description: ${JSON.stringify(source.description)}`,
    `editUrl: ${JSON.stringify(`${REPOSITORY}/edit/main/${source.from}`)}`,
    '---',
    '',
    `<!-- Copied from ${source.from} by website/scripts/sync-docs.mjs. Edit that file instead. -->`,
    '',
  ];
  return `${front.join('\n')}${out.join('\n').trimEnd()}\n`;
}

// A copy must never be committed: it would go stale, and lint would check generated text.
const ignored = readFileSync(path.join(root, 'website/.gitignore'), 'utf8').split(/\r?\n/);
const unlisted = SOURCES.map((source) => `src/content/docs/${source.to}.md`).filter(
  (copy) => !ignored.includes(copy),
);
if (unlisted.length > 0) {
  throw new Error(`Add the copies to website/.gitignore: ${unlisted.join(', ')}`);
}

for (const source of SOURCES) {
  const file = path.join(content, `${source.to}.md`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, convert(source));
}
console.log(`Copied ${SOURCES.length} documents into the site.`);
