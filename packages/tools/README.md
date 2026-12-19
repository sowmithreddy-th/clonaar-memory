# @clonaar/tools

Memory tools for AI assistants, with wording tested on real models. Your app keeps the memory;
these tools give the model the words that make it use that memory well:

| Tool                 | What it is for                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `save_memories`      | Saves lasting facts the user shares, including ones mentioned while asking for something else |
| `recall_my_memories` | Reads the user's own facts that bear on a plan, a recommendation or a choice                  |
| `ask_about_people`   | Reads what people the user knows chose to share, for a gift, a meal, a trip or advice         |
| `list_people`        | Names the people the user can ask about                                                       |
| `list_my_memories`   | Lists what is kept about the user                                                             |

> Part of [Clonaar Memory](https://github.com/sowmithreddy-th/clonaar-memory). Version 0.1: the API
> may still change before 1.0.

## Why the words matter

A memory tool only helps if the model calls it at the right moments. People rarely say "remember
that I'm vegetarian"; they say "I'm vegetarian, what should I cook tonight?". A plain "save facts
about the user" description misses that, and a pushy one ("ALWAYS call this") makes the model save
small talk, and gets a ChatGPT connector flagged as a "Suspicious Instruction".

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

```sh
npm install @clonaar/tools @clonaar/filter
```

Python: `pip install clonaar-memory` and `from clonaar_memory.tools import memory_tools` gives the
same texts, word for word (a test checks it).

## Use it

You write the storage, one function per tool; leave one out and that tool is not offered. The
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

## What ask_about_people sends back

For each person named, in order:

```json
{
  "person": "sam",
  "id": "sam",
  "name": "Sam",
  "shared": ["Can't handle spicy food"],
  "how_to_answer": "Answer from what Sam shared, keeping three things apart: ..."
}
```

- **Only what bears on the question.** With a filter, a model reads each person's shared facts
  against the question and keeps at most 5 (`maxFacts`): "a birthday present" shares no words with
  "loves gardening", and still finds it. If that check fails, nothing is sent and the result says
  the person could not be checked.
- **The rules travel with the facts.** `how_to_answer` tells the model to give what was shared as
  theirs, mark a guess and give its reason, and never guess someone's money choices, feelings or
  what is happening in their life. They follow published work on AI copies of people
  ([`src/answering.ts`](src/answering.ts)).
- **A refusal that reveals nothing.** Not found, not shared with this user, blocked: every one reads
  `{ "person": "...", "available": false }`.

Who may ask about whom is yours to decide in `findPeople`. The tools never see anyone your store
did not return.

## What these tools do not do

- They store nothing. Duplicates, updates ("moved to Denver" replacing "lives in Chicago") and
  deletion are your store's job; the save description tells the model that the app sets an earlier
  fact aside, so return `{ status: 'already' }` or `{ status: 'stored', replaced }` when yours does.
- Without a filter every fact is saved private, and `ask_about_people` sends each person's first
  `maxFacts` facts in your store's order.
- The filter is not perfect ([measured](../../benchmarks/paper)). Do not make it the only guard for
  data that must never leak.

## License

Apache-2.0
