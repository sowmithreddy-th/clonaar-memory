import type { ReadyMadeStore } from '@clonaar/tools';
import { type Identity, ME } from './home.js';

/** The kind of file this is, so another JSON file is never read as one. */
export const SHARE_FORMAT = 'clonaar-memory/shared-facts';
const MOST_FACTS = 1_000;
const LONGEST_FACT = 1_000;

/** A file of one person's shared facts, written by `export` and read by `import`. */
export interface ShareFile {
  readonly format: typeof SHARE_FORMAT;
  readonly version: 1;
  readonly person: Identity;
  readonly exportedAt: string;
  /** Only the facts placed `shared`. Private facts never leave the computer. */
  readonly facts: readonly string[];
}

/** Your shared facts, as a file to send to a friend. */
export async function exportShared(
  store: ReadyMadeStore,
  me: Identity,
  now: Date = new Date(),
): Promise<ShareFile> {
  const shared = await store.listMemories({ userId: ME }, 'shared');
  return {
    format: SHARE_FORMAT,
    version: 1,
    person: me,
    exportedAt: now.toISOString(),
    facts: shared.map((fact) => fact.text),
  };
}

/** Reads a share file, or throws an Error with a sentence saying what is wrong with it. */
export function readShareFile(text: string): ShareFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This is not a Clonaar Memory share file: it is not JSON.');
  }
  const file = data as Partial<ShareFile> | null;
  if (file?.format !== SHARE_FORMAT || file.version !== 1) {
    throw new Error('This is not a Clonaar Memory share file (version 1).');
  }
  const person = file.person as Partial<Identity> | undefined;
  if (
    typeof person?.id !== 'string' ||
    typeof person.name !== 'string' ||
    person.id.trim() === '' ||
    person.name.trim() === '' ||
    person.id.length > 100 ||
    person.name.length > 100
  ) {
    throw new Error('The share file does not say whose facts these are.');
  }
  const facts = file.facts;
  if (
    !Array.isArray(facts) ||
    facts.length > MOST_FACTS ||
    !facts.every(
      (fact) => typeof fact === 'string' && fact.trim() !== '' && fact.length <= LONGEST_FACT,
    )
  ) {
    throw new Error(
      `The share file's facts must be a list of at most ${MOST_FACTS} texts of at most ${LONGEST_FACT} characters.`,
    );
  }
  return {
    format: SHARE_FORMAT,
    version: 1,
    person: { id: person.id.trim(), name: person.name.trim() },
    exportedAt: typeof file.exportedAt === 'string' ? file.exportedAt : '',
    facts,
  };
}

/**
 * Adds a friend's shared facts, so your assistant can ask about them. Importing a newer file from
 * the same person replaces what they shared before: facts no longer in it are deleted.
 */
export async function importShared(
  store: ReadyMadeStore,
  file: ShareFile,
  me: Identity,
): Promise<{ name: string; facts: number; removed: number }> {
  const { id, name } = file.person;
  if (id === me.id || id === ME) {
    throw new Error('This file holds your own facts; send it to a friend instead.');
  }
  const person = `friend:${id}`;
  store.addPerson(person, name);
  store.share(person, ME);
  const keep = new Set(file.facts.map((fact) => fact.trim()));
  let removed = 0;
  for (const fact of await store.listMemories({ userId: person }, undefined)) {
    if (!keep.has(fact.text) && store.forget(person, fact.text)) removed++;
  }
  await store.save(
    { userId: person },
    [...keep].map((text) => ({ text, placement: 'shared' as const })),
  );
  return { name, facts: keep.size, removed };
}

/** Stops your assistant asking about a friend you imported, and deletes their facts. */
export async function removeFriend(store: ReadyMadeStore, name: string): Promise<boolean> {
  const wanted = name.trim().toLowerCase();
  const people = await store.listPeople({ userId: ME });
  const friend = people.find((person) => person.name.toLowerCase() === wanted);
  if (!friend) return false;
  for (const fact of await store.listMemories({ userId: friend.id }, undefined)) {
    store.forget(friend.id, fact.text);
  }
  store.stopSharing(friend.id, ME);
  return true;
}
