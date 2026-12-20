import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

/** The id the local user has in their own memory file. Never leaves the computer. */
export const ME = 'me';

/** Who you are to the people you send your shared facts to. */
export interface Identity {
  /** A random id, made once, so two friends with the same name never mix. */
  readonly id: string;
  readonly name: string;
}

/** The folder that holds the memory: CLONAAR_MEMORY_HOME, else `~/.clonaar`. */
export function homeFolder(env: Readonly<Record<string, string | undefined>>): string {
  const folder = env.CLONAAR_MEMORY_HOME || path.join(homedir(), '.clonaar');
  mkdirSync(folder, { recursive: true });
  return folder;
}

/** The memory file, or the demo's own file, so trying the demo never touches your memory. */
export function memoryFile(folder: string, demo: boolean): string {
  return path.join(folder, demo ? 'demo.db' : 'memory.db');
}

const identityFile = (folder: string) => path.join(folder, 'identity.json');

/** Your identity, made the first time it is needed. A name given here is kept for next time. */
export function identity(folder: string, name?: string): Identity {
  const file = identityFile(folder);
  let current: Identity | undefined;
  if (existsSync(file)) {
    const read = JSON.parse(readFileSync(file, 'utf8')) as Partial<Identity>;
    if (typeof read.id === 'string' && typeof read.name === 'string') {
      current = { id: read.id, name: read.name };
    }
  }
  const wanted = name?.trim();
  if (current && (!wanted || wanted === current.name)) return current;
  const next: Identity = {
    id: current?.id ?? randomUUID(),
    name: wanted || current?.name || 'You',
  };
  writeFileSync(`${file}.new`, `${JSON.stringify(next, null, 2)}\n`);
  renameSync(`${file}.new`, file);
  return next;
}
