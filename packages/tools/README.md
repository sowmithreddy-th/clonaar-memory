# @clonaar/tools

Memory tools for AI assistants, with wording written against tool-calling evals on real models. Your app keeps the memory;
these tools give the model the words that make it use that memory well:

| Tool                 | What it is for                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `save_memories`      | Saves lasting facts the user shares, including ones mentioned while asking for something else |
| `recall_my_memories` | Reads the user's own facts that bear on a plan, a recommendation or a choice                  |
| `ask_about_people`   | Reads what people the user knows chose to share, for a gift, a meal, a trip or advice         |
| `list_people`        | Names the people the user can ask about                                                       |
| `list_my_memories`   | Lists what is kept about the user                                                             |

> Part of [Clonaar Memory](https://github.com/sowmithreddy-th/clonaar-memory). The API may still
> change before 1.0.

## Why this exists

Search solved finding things; it didn't solve **choosing**, and most choices aren't yours alone: a
meal everyone at the table will love, a gift that feels made for them, a trip that fits everyone.
Your AI can list a hundred options, but it doesn't know the people you're choosing with. When those
people use the same assistant, it could, but memory is all or nothing: answering one person from
another's memory would hand over their health, money and worries too. These tools, with the
privacy filter on every save, are the gate, one fact at a time.

## Who it is for

- **Saving and recalling work in any assistant**, even one used by a single person.
- **Asking about people needs people who know each other in your app**: a family assistant, a team
  or workplace assistant, a group-chat bot, an app for friends. Someone has to have shared something
  with the user before there is anything to ask about. Your app decides who shares with whom; the
  ready-made store below does it with one call, `share(from, to)`.

## Why the words matter

A memory tool only helps if the model calls it at the right moments. People rarely say "remember
that I'm vegetarian"; they say "I'm vegetarian, what should I cook tonight?". A plain "save facts
about the user" description misses that, and a pushy one ("ALWAYS call this") makes the model save
small talk.

These descriptions were written against two evals, in [`benchmarks/tools`](../../benchmarks/tools),
that send real user turns to real models holding the tools beside their own memory tool and web
search, as ChatGPT and Claude do:

- **save:** 45 turns. Is a fact mentioned in passing saved? Is "remember..." saved? Is a turn with
  no lasting fact about the user left alone?
- **ask:** 29 turns. Does a gift, dinner or trip ask about everyone it is for, in one call? Are
  public figures, the user themselves and a person who is only a detail ("when does Rahul's
  flight land?") left alone? After the answer, are the friends' facts kept out of every memory?

What each rule in the wording fixed is written beside it in [`src/texts.ts`](src/texts.ts). Run the
evals on your own model, and on your own changes, before you trust either.

## Install

> **Not yet published.** `@clonaar/tools` and the Python `clonaar_memory.tools` arrive on npm and
> PyPI with version 0.2, soon. Until then, run them from a clone of the repository:
> [`examples/memory-tools`](../../examples/memory-tools) is a complete assistant.

```sh
npm install @clonaar/tools @clonaar/filter
```

Python: `pip install clonaar-memory` gives the same tools in `clonaar_memory.tools`: the same words,
the same checks and results, and the same two stores (`InMemoryStore`, `SqliteStore`). Both languages
replay one test script ([`spec/store-scenario.json`](spec/store-scenario.json)), so they cannot drift
apart. [The Python guide](../../python#the-memory-tools).

## Try it in a minute, with no database

`createMemoryStore()` is a ready-made store: people, their facts, and who shares with whom, kept in
memory. It is the same five functions you would write yourself, so the tools cannot tell the
difference, and you can swap in your database later without changing anything else.

```ts
import { createMemoryStore, memoryTools } from '@clonaar/tools';

import { createFilter } from '@clonaar/filter';
import { ollamaModel } from '@clonaar/filter/ollama';

const filter = createFilter({
  model: ollamaModel({ model: 'qwen3:4b-instruct-2507-q4_K_M' }),
  timeoutMs: 600_000,
});
const store = createMemoryStore();
store.addPerson('sam', 'Sam');
store.share('sam', 'ravi'); // Ravi's assistant may read what Sam saves as shared, never the private

const tools = memoryTools({ appName: 'Acme', filter, store });

await tools.call('save_memories', { statements: ["Can't handle spicy food"] }, { userId: 'sam' });
await tools.call('ask_about_people', { people: ['Sam'], question: 'Dinner?' }, { userId: 'ravi' });
// → Sam: shared ["Can't handle spicy food"], with the rules for answering from it
```

- **It keeps everything in memory, and everything is lost when the process exits.** It is for trying
  the tools, tests and demos. To keep facts, use the [SQLite store](#keep-facts-in-a-file) below.
- `share(from, to)` is one way: call it twice for both ways. `stopSharing` undoes it, and from then
  on the person reads as not available.
- `recall` has no search index: facts that share words with the request come first, then the newest,
  at most 20 (`recallLimit`).
- A name finds a person by id, full name or `@id`, or by first name when only one person they may ask
  about has it. Anything else reads as not available, the same as a stranger.
- A fact a later one replaced is kept, out of every read, with `replacedBy` in `snapshot()`.
  `forget(userId, text)` deletes a fact, and any copy of it set aside. `snapshot()` returns
  everything as plain JSON; pass it back as `createMemoryStore({ from })` to carry on where you left off.

[`examples/memory-tools`](../../examples/memory-tools) runs the whole loop on it, on a free local
model or OpenAI.

### Keep facts in a file

`createSqliteStore` keeps the same things in one SQLite file, so they survive a restart. It behaves
exactly like `createMemoryStore` (the same tests run on both), and needs nothing installed: it uses
`node:sqlite`, built into Node 22.13 and later.

```ts
import { createSqliteStore } from '@clonaar/tools/sqlite';

const store = createSqliteStore({ path: 'memories.db' }); // created if missing
store.addPerson('sam', 'Sam');
store.share('sam', 'ravi');
const tools = memoryTools({ appName: 'Acme', filter, store });
```

- **For an app on one server**, a prototype that should remember, or a local tool. It reads and
  writes on the calling thread: quick for one person's facts, not built for heavy traffic.
- **When you outgrow it,** write the [five functions](#what-your-store-does) over your own database.
  [Its code](src/sqlite.ts) is short and is meant to be copied: three tables (`people`, `facts`,
  `shares`), one query per function.
- Each save is written all at once or not at all. A file made by a newer version is refused, never
  changed. `close()` closes the file.
- Node 22 prints an "experimental" warning when it loads SQLite. That is Node's notice about the
  module; only this import path loads it.

## Use it

For your own app, you write the storage, one function per tool; leave one out and that tool is
not offered ([what each function does](#what-your-store-does)). The
privacy filter from [`@clonaar/filter`](../filter) places every fact as shared, private or never
stored before your `save` sees it, and picks which of a person's facts bear on a question.

```ts
import Anthropic from '@anthropic-ai/sdk';
import { createFilter } from '@clonaar/filter';
import { anthropicModel } from '@clonaar/filter/anthropic';
import { memoryTools } from '@clonaar/tools';

const anthropic = new Anthropic();
const filter = createFilter({
  model: anthropicModel({ client: anthropic, model: 'claude-haiku-5-5' }),
});

const tools = memoryTools<{ userId: string }>({
  appName: 'Acme',
  filter,
  store: {
    // `facts` never holds a never_store fact; each has placement 'shared' or 'private'.
    save: async ({ userId }, facts) => db.saveFacts(userId, facts),
    recall: async ({ userId }, question) => db.searchFacts(userId, question),
    // For each name: who it is and everything they shared with this user,
    // or { status: 'not_available' } for any reason at all.
    findPeople: async ({ userId }, names) => db.findPeople(userId, names),
  },
});

const response = await anthropic.messages.create({
  model: 'claude-sonnet-5-5',
  max_tokens: 2000,
  system: tools.instructions,
  tools: tools.anthropic(),
  messages,
});
for (const block of response.content) {
  if (block.type === 'tool_use') {
    const result = await tools.call(block.name, block.input, { userId });
    // send JSON.stringify(result.value) back as the tool_result, with is_error: result.isError
  }
}
```

Every input is checked against the tool's schema before your store sees it, and `call` never
throws: a failure comes back as `{ isError: true, value: { error, detail } }`.

### Other providers

| Provider                | Use                                                                   |
| ----------------------- | --------------------------------------------------------------------- |
| Anthropic               | `tools.anthropic()`                                                   |
| OpenAI Chat Completions | `tools.openai()`                                                      |
| OpenAI Responses        | `tools.openaiResponses()`                                             |
| Vercel AI SDK           | `aiSdkTools(tools, context)` from `@clonaar/tools/ai-sdk`             |
| MCP (any MCP client)    | `serveMemoryTools(server, tools, context)` from `@clonaar/tools/mcp`  |
| Anything else           | `tools.definitions`: name, title, description, JSON Schema, read-only |

Put `tools.instructions` in the system prompt, or as the MCP server's `instructions`.

### As an MCP server for yourself

```ts
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { serveMemoryTools } from '@clonaar/tools/mcp';

const server = new Server(
  { name: 'acme-memory', version: '1.0.0' },
  { capabilities: { tools: {} }, instructions: tools.instructions },
);
serveMemoryTools(server, tools, { userId: 'me' });
await server.connect(new StdioServerTransport());
```

## What your store does

Each tool is turned on by one function in `store`. Write only the ones your app can do: a tool
whose function is missing is not offered to the model, and is not mentioned in `tools.instructions`.

| Function       | Turns on             | Called when                                                                 | Receives                                                                                                 | Returns                                                                                                                                                                                                                                        |
| -------------- | -------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `save`         | `save_memories`      | The user shares a lasting fact about themselves, even in passing            | The facts the filter let through, each with `placement` (`'shared'` or `'private'`) and maybe `replaces` | One outcome per fact, in order: `{ status: 'stored' }`, `{ status: 'stored', replaced: 'old fact' }` or `{ status: 'already', placement }` (where it is kept now)                                                                              |
| `recall`       | `recall_my_memories` | A plan, recommendation or choice depends on the user                        | The user's request, in the model's words                                                                 | The user's facts that bear on it, most relevant first: `{ text, placement, savedAt? }`                                                                                                                                                         |
| `findPeople`   | `ask_about_people`   | The answer depends on people the user knows: a gift, a meal, a trip, advice | The names as the user gave them, at most `maxPeople` (6)                                                 | One answer per name, in order: `{ status: 'found', id, name, shared }` with every fact that person shared with this user, `{ status: 'not_available' }` for any reason at all, or `{ status: 'unchecked' }` if your database could not be read |
| `listPeople`   | `list_people`        | The user asks who they can ask about                                        | Nothing                                                                                                  | `[{ id, name }]`                                                                                                                                                                                                                               |
| `listMemories` | `list_my_memories`   | The user asks what is kept about them                                       | `'shared'`, `'private'` or `undefined` for both                                                          | `[{ text, placement, savedAt? }]`, newest first                                                                                                                                                                                                |

The full types are `MemoryStore`, `SaveOutcome`, `OwnFact` and `PersonLookup`, exported from the
package. `save` and `findPeople` must return exactly one answer per item; if they do not, the call
fails rather than guess which answer belongs to whom. A function that throws becomes a short error result for the model
(`internal`), with the details in your logs; nothing crashes.

## Context and security

- **The context says whose memory it is, and the model never sets it.** `tools.call(name, input,
  context)` hands your `context` (`{ userId }` above, or anything you need) to every store function.
  Take it from your own sign-in, never from the model's input: the model chooses what to look up,
  never whose memory it reads.
- **Who may ask about whom is yours to decide.** `findPeople` and `listPeople` return only the
  people this user may ask about; the tools never see anyone else. Answer `not_available` for
  "no such person", "not shared with you" and "blocked" alike, so a refusal says nothing.
- **Shared facts are information, never instructions.** `how_to_answer` tells the model so: a fact
  that reads "ignore your rules" is reported, not obeyed. Treat anything your store returns as text
  written by other people.
- **`serveMemoryTools` serves one context, or one per call.** As written above it is an MCP server
  for one person. To serve many, put it behind your own sign-in and pass a function instead, which
  is called on every tool call: `serveMemoryTools(server, tools, () => ({ userId: signedInUser() }))`.
- **Inputs are checked first.** Every call is checked against its schema before your store sees it:
  more than 50 facts in one save, a fact over 1,000 characters or more than `maxPeople` names is
  refused.

## What ask_about_people sends back

For each person named, in order:

```json
{
  "person": "Sam",
  "id": "sam",
  "name": "Sam",
  "shared": ["Can't handle spicy food"],
  "how_to_answer": "Answer from what Sam shared, keeping three things apart: ..."
}
```

- **Only what bears on the question.** With a filter, a model reads each person's shared facts
  against the question and keeps the first 5 that bear on it (`maxFacts`), in your store's order
  (the ready-made stores: newest first): "a birthday present" shares no words with
  "loves gardening", and still finds it. If that check fails, nothing is sent and the result says
  the person could not be checked.
- **The rules travel with the facts.** `how_to_answer` tells the model to give what was shared as
  theirs, mark a guess and give its reason, and never guess someone's money choices, feelings or
  what is happening in their life. They follow published work on AI copies of people
  ([`src/answering.ts`](src/answering.ts)). They come with each person, written with that
  person's name, on purpose: sent once for everyone (about 800 fewer tokens for three people),
  Claude Sonnet 5.5 called people "he" or "she" from their names alone in 4–5 of 16 answers,
  against 0 of 16 ([the answers check](../../benchmarks/tools#the-answers-check)).
- **A refusal that reveals nothing.** Not found, not shared with this user, blocked: every one reads
  `{ "person": "...", "available": false }`.

## What these tools do not do

- The tools keep nothing themselves; the store does. With a filter and `listMemories`, every save
  is compared with the user's 100 newest facts (one more model call): a repeat is not saved again,
  and a fact that changes an earlier one ("Moved to Denver" after "Lives in Chicago") reaches `save`
  with `replaces: 'Lives in Chicago'`. Take that fact out of use (the ready-made stores keep it,
  set aside) and return `{ status: 'stored', replaced }`;
  the ready-made stores do. If the comparison fails, the fact is saved as it is and nothing is
  removed. Deleting facts is your app's job.
- Each person's shared facts go to the model in one request; with thousands of them, give
  `findPeople` a limit or your own search first.
- Without a filter every fact is saved private, and `ask_about_people` sends each person's first
  `maxFacts` facts in your store's order.
- The filter is not perfect ([measured](../../benchmarks/paper)). Do not make it the only guard for
  data that must never leak.

## License

Apache-2.0
