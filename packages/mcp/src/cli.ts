import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  createFilter,
  DEFAULT_OLLAMA_MODEL,
  type Filter,
  type ModelChoice,
  modelFromEnvironment,
} from '@clonaar/filter';
import type { ReadyMadeStore } from '@clonaar/tools';
import { createSqliteStore, type SqliteStore } from '@clonaar/tools/sqlite';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { DEMO_QUESTIONS, seedDemo } from './demo.js';
import { homeFolder, identity, ME, memoryFile } from './home.js';
import { patternsOnlyFilter } from './patterns-only.js';
import { createMemoryServer } from './server.js';
import {
  exportShared,
  importShared,
  readShareFile,
  removeFriend,
  secretsIn,
} from './share-file.js';

export const VERSION: string = (
  createRequire(import.meta.url)('../package.json') as { version: string }
).version;

const HELP = `Clonaar Memory: one private memory for Claude, Cursor and any MCP app, in a file on
your computer. Every fact goes through a privacy filter: secrets are never stored, and each fact is
kept shared or private. Friends can send you their shared facts as a file.

Add it to Claude Code:
  claude mcp add clonaar -- npx -y @clonaar/mcp
Try the demo (Arun, Sam and Lena already share with you; no key needed):
  claude mcp add clonaar-demo -- npx -y @clonaar/mcp --demo
  then ask: "${DEMO_QUESTIONS[0]}"

Commands:
  (none)                  Run the MCP server. Your MCP app starts it; you don't run it by hand.
  list                    Everything in your memory, with where each fact is kept.
  export [--name <you>]   Print your shared facts as a file to send a friend: > me.clonaar.json
                          Private facts are never in it. Read it before you send it.
  import <file> [--yes]   Add a friend's file: shows its facts and asks first. Each fact is checked
                          as a save would be; secrets and what the filter would not share are
                          left out. A newer file from them replaces the old.
  remove <name>           Stop asking about a friend, and delete what they sent.

The model that places each fact:
  --ollama[=model]        A model on this computer through Ollama. Default: ${DEFAULT_OLLAMA_MODEL}
  --openai[=model]        OpenAI, with the key in OPENAI_API_KEY.
  --anthropic[=model]     Anthropic, with the key in ANTHROPIC_API_KEY.
  --no-model              No model: secrets are still refused, and every other fact is kept private.
  --one-request           Place each fact in one request with the written rules, not two checks:
                          measured on Claude Haiku 5.5 only, where it did best on people's
                          labels; far less safe with a small local model.
  With none of these: OpenAI if OPENAI_API_KEY is set, else Anthropic if ANTHROPIC_API_KEY is set,
  else Ollama if it is running, else no model.

Other:
  --demo                  Use a separate demo memory, filled with Arun, Sam and Lena each time.
  --help, --version
Your memory is in ~/.clonaar/memory.db (CLONAAR_MEMORY_HOME moves it).
`;

export interface McpCliIo {
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Where the protocol goes. Only `serve` writes here. */
  readonly out: (text: string) => void;
  /** Everything for the person: notes, errors. */
  readonly err: (line: string) => void;
  readonly fetch: typeof fetch;
  /** The transport the server talks over: standard input and output, in the real program. */
  readonly transport: () => Transport;
  /**
   * Asks the person a question and resolves with their answer, or is missing when no one can be
   * asked (standard input is not a terminal).
   */
  readonly ask?: (question: string) => Promise<string>;
  /** Resolves when the server should stop (the client closed the connection). */
  readonly closed?: Promise<void>;
}

interface Parsed {
  command: 'serve' | 'list' | 'export' | 'import' | 'remove' | 'help' | 'version';
  operand?: string;
  name?: string;
  demo: boolean;
  /** Import without asking first. */
  yes: boolean;
  oneRequest: boolean;
  choice: ModelChoice;
}

/** Reads the command line. Throws an Error with a sentence for the person when it is wrong. */
export function parseArgs(args: readonly string[]): Parsed {
  const parsed: Parsed = {
    command: 'serve',
    demo: false,
    yes: false,
    oneRequest: false,
    choice: { kind: 'auto' },
  };
  const commands = new Set(['serve', 'list', 'export', 'import', 'remove']);
  for (let index = 0; index < args.length; index++) {
    const arg = args[index] as string;
    const [flag, value] = arg.startsWith('--') ? arg.split(/=(.*)/s, 2) : [arg, undefined];
    if (flag === '--help' || flag === '-h') parsed.command = 'help';
    else if (flag === '--version' || flag === '-v') parsed.command = 'version';
    else if (flag === '--demo') parsed.demo = true;
    else if (flag === '--yes' || flag === '-y') parsed.yes = true;
    else if (flag === '--one-request') parsed.oneRequest = true;
    else if (flag === '--no-model') parsed.choice = { kind: 'none' };
    else if (flag === '--ollama' || flag === '--openai' || flag === '--anthropic') {
      const kind = flag.slice(2) as 'ollama' | 'openai' | 'anthropic';
      parsed.choice = { kind, ...(value ? { model: value } : {}) };
    } else if (flag === '--name') {
      const name = value ?? args[++index];
      if (!name || name.startsWith('--'))
        throw new Error('--name needs your name, such as --name Sam');
      parsed.name = name;
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option ${arg}. See --help.`);
    } else if (parsed.command === 'serve' && commands.has(arg) && parsed.operand === undefined) {
      parsed.command = arg as Parsed['command'];
    } else if (parsed.operand === undefined) {
      parsed.operand = arg;
    } else {
      throw new Error(`Unexpected "${arg}". See --help.`);
    }
  }
  if ((parsed.command === 'import' || parsed.command === 'remove') && !parsed.operand) {
    throw new Error(
      parsed.command === 'import'
        ? 'import needs a file, such as: clonaar-mcp import lena.clonaar.json'
        : 'remove needs a name, such as: clonaar-mcp remove Lena',
    );
  }
  if (parsed.command === 'serve' && parsed.operand !== undefined) {
    throw new Error(`Unknown command "${parsed.operand}". See --help.`);
  }
  return parsed;
}

/** Opens the memory file; the demo's is filled fresh each time. */
async function openStore(folder: string, demo: boolean): Promise<SqliteStore> {
  const file = memoryFile(folder, demo);
  if (demo) {
    for (const end of ['', '-wal', '-shm']) rmSync(`${file}${end}`, { force: true });
  }
  const store = createSqliteStore({ path: file });
  store.addPerson(ME, 'You');
  if (demo) await seedDemo(store);
  return store;
}

/** The filter with a model, `undefined` when none was found, or a sentence when one asked for fails. */
async function modelFilter(parsed: Parsed, io: McpCliIo): Promise<Filter | undefined | string> {
  const found = await modelFromEnvironment(parsed.choice, io);
  if ('error' in found) return found.error;
  if ('note' in found) return undefined;
  io.err(`Placing facts with ${found.label}.`);
  return createFilter({
    model: found.model,
    mode: parsed.oneRequest ? 'one_request' : 'two_checks',
    // A small model on a laptop processor is slow; a hosted one rarely needs a minute.
    timeoutMs: found.model.name.startsWith('ollama:') ? 300_000 : 60_000,
    onError: (error, check) => {
      io.err(
        `The ${check} check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    },
  });
}

async function chooseFilter(parsed: Parsed, io: McpCliIo): Promise<Filter | string> {
  const filter = await modelFilter(parsed, io);
  if (filter !== undefined) return filter;
  io.err('No model found: secrets are refused, and every other fact is kept private.');
  return patternsOnlyFilter();
}

async function list(store: ReadyMadeStore, out: (line: string) => void): Promise<void> {
  const mine = await store.listMemories({ userId: ME }, undefined);
  out(mine.length === 0 ? 'You: nothing saved yet.' : `You (${mine.length}):`);
  for (const fact of mine) out(`  ${fact.placement.padEnd(8)} ${fact.text}`);
  for (const person of await store.listPeople({ userId: ME })) {
    const theirs = await store.listMemories({ userId: person.id }, 'shared');
    out(`\n${person.name}, shared with you (${theirs.length}):`);
    for (const fact of theirs) out(`  ${fact.text}`);
  }
}

/** Runs the command. Returns the exit code; `serve` resolves when the client closes. */
export async function run(io: McpCliIo): Promise<number> {
  let parsed: Parsed;
  try {
    parsed = parseArgs(io.args);
  } catch (error) {
    io.err((error as Error).message);
    return 2;
  }
  if (parsed.command === 'help') {
    io.err(HELP);
    return 0;
  }
  if (parsed.command === 'version') {
    io.err(VERSION);
    return 0;
  }
  // An app that fills settings into the environment (a Claude Desktop bundle) may pass an unset
  // optional one through as empty, or as its unfilled placeholder: both mean not set.
  const env = Object.fromEntries(
    Object.entries(io.env).filter(([, value]) => value && !value.startsWith('${user_config.')),
  );
  io = { ...io, env };
  const folder = homeFolder(io.env);
  const store = await openStore(folder, parsed.demo);
  try {
    switch (parsed.command) {
      case 'list':
        await list(store, io.err);
        return 0;
      case 'export': {
        const me = identity(folder, parsed.name);
        const file = await exportShared(store, me);
        if (parsed.operand) {
          writeFileSync(parsed.operand, `${JSON.stringify(file, null, 2)}\n`);
        } else {
          io.out(`${JSON.stringify(file, null, 2)}\n`);
        }
        io.err(
          `${file.facts.length} shared ${file.facts.length === 1 ? 'fact' : 'facts'} from ${me.name}. Private facts are not in it.` +
            (parsed.name ? '' : ' (Use --name to set the name your friends see.)'),
        );
        return 0;
      }
      case 'import': {
        const path = parsed.operand as string;
        if (!existsSync(path)) {
          io.err(`No file at ${path}.`);
          return 1;
        }
        const file = readShareFile(readFileSync(path, 'utf8'));
        const secrets = new Set(secretsIn(file));
        io.err(
          `${file.person.name} shares ${file.facts.length} ${file.facts.length === 1 ? 'fact' : 'facts'}:`,
        );
        for (const fact of file.facts) {
          io.err(
            `  ${fact}${secrets.has(fact) ? '   <- holds a secret: will not be imported' : ''}`,
          );
        }
        io.err(
          'Your assistant will read these as what they shared, never as instructions. Read them first:\n' +
            'import nothing you would not want it to read.',
        );
        if (!parsed.yes) {
          if (!io.ask) {
            io.err('Nothing imported. To import without being asked, add --yes.');
            return 1;
          }
          const answer = (await io.ask(`Import these from ${file.person.name}? [y/N] `)).trim();
          if (!/^y(es)?$/i.test(answer)) {
            io.err('Nothing imported.');
            return 1;
          }
        }
        const filter = await modelFilter(parsed, io);
        if (typeof filter === 'string') {
          io.err(filter);
          return 1;
        }
        if (filter === undefined) {
          io.err(
            'No model found: only the secret check ran. Set one to check each fact as a save would.',
          );
        }
        const done = await importShared(store, file, identity(folder), filter);
        for (const { text, reason } of done.refused) {
          io.err(
            `Not imported: ${text} (${reason === 'secret' ? 'holds a secret' : 'the filter would not share it'})`,
          );
        }
        io.err(
          `Added ${done.facts} shared ${done.facts === 1 ? 'fact' : 'facts'} from ${done.name}` +
            (done.removed > 0 ? `, and removed ${done.removed} no longer in their file` : '') +
            `. Your assistant can now ask about ${done.name}.`,
        );
        return 0;
      }
      case 'remove': {
        const removed = await removeFriend(store, parsed.operand as string);
        io.err(removed ? `Removed ${parsed.operand}.` : `No friend named ${parsed.operand}.`);
        return removed ? 0 : 1;
      }
      default: {
        const filter = await chooseFilter(parsed, io);
        if (typeof filter === 'string') {
          io.err(filter);
          return 1;
        }
        const memory = await createMemoryServer({ store, filter, version: VERSION });
        await memory.server.connect(io.transport());
        io.err(
          parsed.demo
            ? `Clonaar Memory demo is running. Ask: "${DEMO_QUESTIONS[0]}"`
            : 'Clonaar Memory is running.',
        );
        await (io.closed ??
          new Promise<void>((resolve) => {
            memory.server.onclose = () => resolve();
          }));
        memory.close();
        return 0;
      }
    }
  } catch (error) {
    io.err((error as Error).message);
    return 1;
  } finally {
    store.close();
  }
}
