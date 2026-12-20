import type { Filter, Placement } from '@clonaar/filter';
import { answeringRules } from './answering.js';
import { type InputSchema, inputSchemas, LIMITS, validate } from './schemas.js';
import {
  askDescription,
  DEFAULT_MAX_PEOPLE,
  instructions,
  listMemoriesDescription,
  listPeopleDescription,
  recallDescription,
  saveDescription,
  TOOL_NAMES,
  type ToolKey,
} from './texts.js';

/** A fact to keep, with where the filter placed it. */
export interface FactToSave {
  readonly text: string;
  /** `shared` reaches the people the user knows; `private` is for the user's own answers only. */
  readonly placement: Exclude<Placement, 'never_store'>;
  /**
   * An earlier fact of the user's, word for word, that this one changes ("Moved to Denver" after
   * "Lives in Chicago"). Take that fact out of use (the ready-made stores keep it, set aside, in
   * `snapshot()`) and report it as `replaced`. Set only when the filter judged it so and your
   * store has `listMemories`.
   */
  readonly replaces?: string;
}

/** What your store did with one fact, in the order given. */
export type SaveOutcome =
  | { readonly status: 'stored'; readonly replaced?: string }
  /**
   * The user already has this fact. `placement` is where it is kept now: if the new verdict was
   * stricter (private over shared), make the kept one private too, never the other way.
   */
  | { readonly status: 'already'; readonly placement?: FactToSave['placement'] };

/** One of the user's own facts. */
export interface OwnFact {
  readonly text: string;
  readonly placement: Exclude<Placement, 'never_store'>;
  readonly savedAt?: Date | string;
}

/** What one person, as the assistant named them, comes to. */
export type PersonLookup =
  /** Someone the user may ask about, with every fact they shared with the user. */
  | {
      readonly status: 'found';
      readonly id: string;
      readonly name: string;
      readonly shared: readonly string[];
    }
  /**
   * No match, not shared with the user, blocked, or any other reason. Every one of them reads the
   * same to the assistant, so a refusal tells it nothing about the person.
   */
  | { readonly status: 'not_available' }
  /** Your store could not be read just now. */
  | { readonly status: 'unchecked'; readonly name?: string };

/** Someone the user may ask about. */
export interface Person {
  readonly id: string;
  readonly name: string;
}

/**
 * Your storage, one function per tool. Leave one out and its tool is not offered. Each receives
 * the context you pass when a tool runs: who the user is, a database handle, anything you need.
 */
export interface MemoryStore<Context> {
  /** Keep these facts for the user. `never_store` facts never reach this function. */
  save?(context: Context, facts: readonly FactToSave[]): Promise<readonly SaveOutcome[]>;
  /** The user's own facts that bear on `question`, most relevant first. */
  recall?(context: Context, question: string): Promise<readonly OwnFact[]>;
  /** Who each of `people` is, as the user named them, and what they shared with this user. */
  findPeople?(context: Context, people: readonly string[]): Promise<readonly PersonLookup[]>;
  /** Everyone the user may ask about. */
  listPeople?(context: Context): Promise<readonly Person[]>;
  /** Everything kept about the user, newest first. */
  listMemories?(context: Context, placement?: OwnFact['placement']): Promise<readonly OwnFact[]>;
}

export interface MemoryToolsOptions<Context> {
  /** The name the assistant calls your memory by: "Acme", "Acme Memory". */
  readonly appName: string;
  readonly store: MemoryStore<Context>;
  /**
   * The privacy filter from `@clonaar/filter`. It places every fact before it is saved, and picks
   * which of a person's shared facts bear on a question. Without one, every fact is saved private
   * and ask_about_people sends at most `maxFacts` of each person's facts, in your store's order.
   */
  readonly filter?: Filter;
  /** People one question may be about. Defaults to 6. */
  readonly maxPeople?: number;
  /** Facts about one person an answer carries. Defaults to 5. */
  readonly maxFacts?: number;
}

/** A tool as every provider describes it. */
export interface ToolDefinition {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly inputSchema: InputSchema;
  readonly readOnly: boolean;
}

/** What a tool returned. `value` is plain JSON: send it back as the tool's result. */
export interface ToolResult {
  readonly isError: boolean;
  readonly value: Record<string, unknown>;
}

export interface MemoryTools<Context> {
  /** The server instructions (MCP) or a paragraph for your system prompt. */
  readonly instructions: string;
  /** The tools offered, in a provider-neutral shape. */
  readonly definitions: readonly ToolDefinition[];
  /** Runs one tool call. Never throws: a failure comes back with `isError: true`. */
  call(name: string, input: unknown, context: Context): Promise<ToolResult>;
  /** The tools for the Anthropic Messages API: `tools` in `messages.create`. */
  anthropic(): Array<{ name: string; description: string; input_schema: InputSchema }>;
  /** The tools for OpenAI Chat Completions: `tools` in `chat.completions.create`. */
  openai(): Array<{
    type: 'function';
    function: { name: string; description: string; parameters: InputSchema };
  }>;
  /** The tools for the OpenAI Responses API: `tools` in `responses.create`. */
  openaiResponses(): Array<{
    type: 'function';
    name: string;
    description: string;
    parameters: InputSchema;
    strict: false;
  }>;
}

/**
 * Builds the memory tools over your own storage.
 *
 * ```ts
 * const tools = memoryTools({ appName: 'Acme', store, filter });
 * const response = await anthropic.messages.create({
 *   model: 'claude-sonnet-5-5',
 *   system: tools.instructions,
 *   tools: tools.anthropic(),
 *   messages,
 * });
 * // for each tool_use block:
 * const result = await tools.call(block.name, block.input, { userId });
 * ```
 */
/** How many of the user's newest facts a new one is compared with, in one model request. */
const EARLIER_FACTS = 100;

export function memoryTools<Context>(options: MemoryToolsOptions<Context>): MemoryTools<Context> {
  const { store, filter } = options;
  const text = { appName: options.appName, maxPeople: options.maxPeople ?? DEFAULT_MAX_PEOPLE };
  const maxPeople = text.maxPeople;
  const maxFacts = options.maxFacts ?? 5;
  for (const [name, value] of [
    ['maxPeople', maxPeople],
    ['maxFacts', maxFacts],
  ] as const) {
    if (!Number.isInteger(value) || value < 1) {
      throw new RangeError(`${name} must be a positive integer.`);
    }
  }
  const schemas = inputSchemas(maxPeople);

  const offered: ToolKey[] = [];
  if (store.save) offered.push('save');
  if (store.recall) offered.push('recall');
  if (store.findPeople) offered.push('ask');
  if (store.listPeople) offered.push('listPeople');
  if (store.listMemories) offered.push('listMemories');
  if (offered.length === 0) {
    throw new TypeError('memoryTools: the store implements none of the tools.');
  }

  const all: Record<ToolKey, ToolDefinition> = {
    save: {
      name: TOOL_NAMES.save,
      title: 'Save memories',
      description: saveDescription(text),
      inputSchema: schemas.save,
      readOnly: false,
    },
    recall: {
      name: TOOL_NAMES.recall,
      title: 'Recall my memories',
      description: recallDescription(text),
      inputSchema: schemas.recall,
      readOnly: true,
    },
    ask: {
      name: TOOL_NAMES.ask,
      title: 'Ask about people',
      description: askDescription(text),
      inputSchema: schemas.ask,
      readOnly: true,
    },
    listPeople: {
      name: TOOL_NAMES.listPeople,
      title: 'List people',
      description: listPeopleDescription(),
      inputSchema: schemas.listPeople,
      readOnly: true,
    },
    listMemories: {
      name: TOOL_NAMES.listMemories,
      title: 'List my memories',
      description: listMemoriesDescription(text),
      inputSchema: schemas.listMemories,
      readOnly: true,
    },
  };
  const definitions = offered.map((key) => all[key]);
  const keyByName = new Map(offered.map((key) => [all[key].name, key]));

  /**
   * How each fact relates to the user's earlier ones: `same` (already kept), the earlier fact it
   * `updates`, or nothing. Needs the filter and `listMemories`; any failure means "nothing", so
   * every fact is saved as it was before this check existed.
   */
  async function relateToEarlier(
    context: Context,
    texts: readonly string[],
  ): Promise<Array<{ same: OwnFact } | { replaces: string } | undefined>> {
    const none = texts.map(() => undefined);
    if (!filter || !store.listMemories || texts.length === 0) return none;
    try {
      const earlier = (await store.listMemories(context)).slice(0, EARLIER_FACTS);
      if (earlier.length === 0) return none;
      const relations = await filter.relateMany(
        texts,
        earlier.map((fact) => fact.text),
      );
      return texts.map((_, index) => {
        const relation = relations[index];
        const fact =
          relation?.relation === 'separate' ? undefined : earlier[relation?.earlier ?? -1];
        if (!relation || !fact) return undefined;
        return relation.relation === 'same' ? { same: fact } : { replaces: fact.text };
      });
    } catch {
      return none;
    }
  }

  async function save(context: Context, statements: string[]): Promise<Record<string, unknown>> {
    const decisions = filter
      ? await filter.placeMany(statements)
      : statements.map(() => ({ placement: 'private' as const }));
    const placed: FactToSave[] = [];
    const placedAt: number[] = [];
    decisions.forEach((decision, index) => {
      if (decision.placement !== 'never_store') {
        placed.push({ text: statements[index] as string, placement: decision.placement });
        placedAt.push(index);
      }
    });
    const relations = await relateToEarlier(
      context,
      placed.map((fact) => fact.text),
    );
    const keep: FactToSave[] = [];
    const keptAt: number[] = [];
    /** Where each fact the user already had is kept, by its index in `placed`. */
    const keptAs = new Map<number, FactToSave['placement']>();
    placed.forEach((fact, at) => {
      const relation = relations[at];
      if (relation && 'same' in relation) {
        // Said again in other words. A stricter verdict must not be lost: a fact kept shared that
        // now reads as private is replaced by the new, private one; otherwise nothing changes.
        if (!(fact.placement === 'private' && relation.same.placement === 'shared')) {
          keptAs.set(at, relation.same.placement);
          return;
        }
        keep.push({ ...fact, replaces: relation.same.text });
      } else {
        keep.push(relation ? { ...fact, replaces: relation.replaces } : fact);
      }
      keptAt.push(placedAt[at] as number);
    });
    const outcomes =
      keep.length > 0 ? await (store.save as NonNullable<typeof store.save>)(context, keep) : [];
    if (outcomes.length !== keep.length) {
      throw new Error(`store.save returned ${outcomes.length} outcomes for ${keep.length} facts.`);
    }
    return {
      results: statements.map((statement, index) => {
        const at = keptAt.indexOf(index);
        if (at < 0) {
          const before = placedAt.indexOf(index);
          return before < 0
            ? { statement, saved: false, reason: 'must not be stored' }
            : {
                statement,
                saved: true,
                placement: keptAs.get(before) ?? (placed[before] as FactToSave).placement,
                alreadySaved: true,
              };
        }
        const outcome = outcomes[at] as SaveOutcome;
        const placement = (keep[at] as FactToSave).placement;
        return outcome.status === 'already'
          ? {
              statement,
              saved: true,
              placement: outcome.placement ?? placement,
              alreadySaved: true,
            }
          : {
              statement,
              saved: true,
              placement,
              ...(outcome.replaced ? { replaced: outcome.replaced } : {}),
            };
      }),
    };
  }

  async function ask(
    context: Context,
    people: string[],
    question: string,
  ): Promise<Record<string, unknown>> {
    const lookups = await (store.findPeople as NonNullable<typeof store.findPeople>)(
      context,
      people,
    );
    if (lookups.length !== people.length) {
      throw new Error(
        `store.findPeople returned ${lookups.length} answers for ${people.length} people.`,
      );
    }
    const answers = await Promise.all(
      lookups.map(async (lookup, index) => {
        const person = people[index] as string;
        if (lookup.status === 'not_available') {
          return { person, available: false };
        }
        const couldNotCheck = (name: string) =>
          `${options.appName} could not check what ${name} shared just now. Say so; it does not mean they shared nothing.`;
        if (lookup.status === 'unchecked') {
          return { person, could_not_check: couldNotCheck(lookup.name ?? person) };
        }
        const who = { person, id: lookup.id, name: lookup.name };
        let shared: readonly string[];
        if (filter) {
          const picked = await filter.selectRelevant(question, lookup.shared, maxFacts);
          if (picked === undefined) {
            return { ...who, could_not_check: couldNotCheck(lookup.name) };
          }
          shared = picked.map((at) => lookup.shared[at] as string);
        } else {
          shared = lookup.shared.slice(0, maxFacts);
        }
        return { ...who, shared, how_to_answer: answeringRules(lookup.name) };
      }),
    );
    return { people: answers };
  }

  async function run(key: ToolKey, input: Record<string, unknown>, context: Context) {
    switch (key) {
      case 'save':
        return save(context, input.statements as string[]);
      case 'ask':
        return ask(context, input.people as string[], input.question as string);
      case 'recall': {
        const facts = await (store.recall as NonNullable<typeof store.recall>)(
          context,
          input.question as string,
        );
        return { memories: facts.map((fact) => ({ text: fact.text, placement: fact.placement })) };
      }
      case 'listPeople': {
        const people = await (store.listPeople as NonNullable<typeof store.listPeople>)(context);
        return { people: people.map((person) => ({ id: person.id, name: person.name })) };
      }
      case 'listMemories': {
        const placement = input.placement as OwnFact['placement'] | undefined;
        const facts = await (store.listMemories as NonNullable<typeof store.listMemories>)(
          context,
          placement,
        );
        return {
          memories: facts.map((fact) => ({
            text: fact.text,
            placement: fact.placement,
            ...(fact.savedAt
              ? {
                  savedAt: fact.savedAt instanceof Date ? fact.savedAt.toISOString() : fact.savedAt,
                }
              : {}),
          })),
        };
      }
    }
  }

  return {
    instructions: instructions(text, offered),
    definitions,
    async call(name, input, context) {
      const key = keyByName.get(name);
      if (!key) {
        return {
          isError: true,
          value: { error: 'unknown_tool', detail: `No tool named ${name}.` },
        };
      }
      const problem = validate(all[key].inputSchema, input);
      if (problem) {
        return { isError: true, value: { error: 'invalid_input', detail: problem } };
      }
      try {
        return {
          isError: false,
          value: await run(key, (input ?? {}) as Record<string, unknown>, context),
        };
      } catch (error) {
        console.error(error);
        return { isError: true, value: { error: 'internal', detail: 'Something went wrong.' } };
      }
    },
    anthropic: () =>
      definitions.map((tool) => ({
        name: tool.name,
        description: tool.description,
        input_schema: tool.inputSchema,
      })),
    openai: () =>
      definitions.map((tool) => ({
        type: 'function' as const,
        function: { name: tool.name, description: tool.description, parameters: tool.inputSchema },
      })),
    openaiResponses: () =>
      definitions.map((tool) => ({
        type: 'function' as const,
        name: tool.name,
        description: tool.description,
        parameters: tool.inputSchema,
        strict: false as const,
      })),
  };
}

export { LIMITS };
