<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/banner-dark.png">
  <img alt="Clonaar Memory. Your AI knows you. And what your people chose to share." src="docs/images/banner-light.png" width="100%">
</picture>

<p align="center"><b>Open-source tools that let an AI assistant use what the people in your life chose to share, and keep everything else private.</b></p>

<p align="center">
  <a href="#the-filter">The filter</a> ·
  <a href="#the-memory-tools">The memory tools</a> ·
  <a href="packages/mcp">MCP server</a> ·
  <a href="benchmarks/tools">Tool evals</a> ·
  <a href="docs/clonaar-memory-paper.pdf">Paper</a> ·
  <a href="https://huggingface.co/datasets/Sowmith-tsr/memory-sharing-benchmark">Dataset</a>
</p>

<p align="center">
  <a href="https://github.com/sowmithreddy-th/clonaar-memory/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/sowmithreddy-th/clonaar-memory/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://www.npmjs.com/package/@clonaar/filter"><img alt="npm" src="https://img.shields.io/npm/v/@clonaar/filter?label=%40clonaar%2Ffilter"></a>
  <a href="https://doi.org/10.20944/preprints202612.2043.v1"><img alt="Paper DOI" src="https://img.shields.io/badge/paper-10.20944%2Fpreprints202612.2043.v1-b24a2f"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg"></a>
</p>

**Clonaar Memory is a privacy filter and a set of memory tools for AI assistants**, for TypeScript and
Python. Before a fact about someone is saved, the filter places it `shared`, `private` or
`never_store`, with a reason, so another person's assistant hears what was meant for them and
nothing else:

| Fact                                     | Placed        | Why                                                |
| ---------------------------------------- | ------------- | -------------------------------------------------- |
| "Is into thriller movies"                | `shared`      | an everyday taste                                  |
| "Is saving to pay off an education loan" | `private`     | money owed                                         |
| "Bank PIN is 4821"                       | `never_store` | caught by a pattern check before any model sees it |

- **Use the filter alone** if you keep memory about people (Mem0, Zep, LangGraph or your own
  database) and need a gate on what other people may read.
- **Use the memory tools too** if you are building an assistant for a family, a team or friends,
  where one person's assistant may ask what another chose to share.
- **Use the MCP server** to give Claude, Cursor or any MCP app one private memory on your own
  computer, with the filter on every save.

You bring the app, the storage and the model, which can be a free one on your own computer. Nothing
here is a hosted service.

**Try it in Claude in one line.** Arun, Sam and Lena already share with you in the demo, and it
needs no key:

```sh
claude mcp add clonaar-demo -- npx -y @clonaar/mcp --demo
```

Then ask: _"Saturday dinner with Arun, Sam and Lena: Thai, steakhouse or Italian?"_ Claude Desktop,
Cursor and VS Code: see [the MCP server](packages/mcp).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/demo-dark.gif">
    <img alt="Clonaar Memory in 30 seconds. Arun, Sam and Lena each tell the assistant about themselves as they chat, and the privacy filter sorts every fact: the quiet restaurants, the marathon training, the thriller movies, the spice, the early runs, the vegan diet and the Thursday yoga are shared, and Sam's student loan stays private. Ravi asks his assistant where the four of them should eat; it calls ask_about_people once, reads only the facts that bear on dinner, and picks the Italian place for everyone with the reasons. Then he asks what helped Sam and Lena fit exercise in, and it answers from what actually worked for them." src="docs/images/demo-light.gif" width="720">
  </picture>
</p>

**What your users can ask:**

- **"Saturday dinner with Arun, Sam and Lena: Thai, steakhouse or Italian?"** One pick that suits
  everyone, with the reasons.
- **"A birthday gift for Arun under $100?"** Ideas from what Arun shared, each with the reason it
  suits him.
- **"I keep failing to fit exercise in. What worked for Sam and Lena?"** What actually worked for
  them, in their own words.

## Why this exists

Search solved finding things; it didn't solve **choosing**, and most choices aren't yours alone: a
meal everyone at the table will love, a gift that feels made for them, a trip that fits everyone.
Your AI can list a hundred options, but it doesn't know the people you're choosing with. When those
people use the same assistant, it could, but memory is all or nothing: answering one person from
another's memory would hand over their health, money and worries too. This repository is the
missing gate, one fact at a time.

## What is in this repository

> **Published today:** `@clonaar/filter` 0.1 on npm (the filter, with OpenAI and Anthropic).
> **Not yet published:** `@clonaar/tools`, `@clonaar/mcp`, the Python filter and tools, the
> terminal command, the one-request mode and the Ollama, AI SDK and LangChain adapters. They are
> here on GitHub and reach npm and PyPI with 0.2; until then, run them from a clone
> ([`examples/memory-tools`](examples/memory-tools) is a complete assistant).

| Package                                | What it does                                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------- |
| [`@clonaar/filter`](packages/filter)   | Places each fact `shared`, `private` or `never_store`, with a reason. Fails safe.           |
| [`@clonaar/tools`](packages/tools)     | Five memory tools for any model (Anthropic, OpenAI, AI SDK, MCP). You supply the storage.   |
| [`@clonaar/mcp`](packages/mcp)         | A local MCP server: one private memory for Claude, Cursor and any MCP app, with the filter. |
| [`clonaar-memory`](python) (Python)    | The filter and the memory tools for Python: the same words, checks, results and stores      |
| [`benchmarks/tools`](benchmarks/tools) | The tool-calling evals the wording was written against: run them on your model              |
| [`dataset`](dataset)                   | 2,622 labelled memory facts and a leaderboard: test your own memory system in one command   |

## The filter

Any app that remembers things about people has to decide what that memory may tell someone else.
`@clonaar/filter` decides it one fact at a time, and says why. Put it in front of the memory you
already keep, and only facts it marks `shared` reach anyone else.

```sh
npm install @clonaar/filter openai
```

```ts
import OpenAI from 'openai';
import { createFilter } from '@clonaar/filter';
import { openAIModel } from '@clonaar/filter/openai';

const filter = createFilter({
  model: openAIModel({ client: new OpenAI(), model: 'gpt-5.4-mini' }),
});

(await filter.place('Is into thriller movies')).placement; // 'shared'
(await filter.place('Bank PIN is 4821')).placement; // 'never_store', the model is never asked

await filter.place('Is saving to pay off an education loan');
// { placement: 'private', reasons: [{ kind: 'kept_private', note: 'money owed' }] }
```

Every call returns `{ placement, reasons }`. If the model is unsure or fails, the fact stays private.
Each batch of up to eight facts takes two model calls, run at the same time; secrets caught by the
pattern check take none. Measured on `gpt-5.4-mini` ([study](benchmarks/paper)): about $0.40 per
1,000 facts and about a second per batch.

- **Try it without code** from a terminal, from version 0.2:
  `npx @clonaar/filter "Is saving to pay off an education loan"`.
- **Any model:** OpenAI, Anthropic, the [Vercel AI SDK](packages/filter#vercel-ai-sdk) (Google,
  Mistral and more), [LangChain](packages/filter#langchain), any OpenAI-compatible API through
  `baseURL`, or a free model on your own computer through Ollama ([example](examples/filter-only)).
- **Python:** the same filter and prompts in [`clonaar_memory.filter`](python#the-privacy-filter).

### How well it works

**Against people.** Three volunteers read a 300-fact sample and called 84 of the facts private
([study](benchmarks/paper)). Below, how many of those 84 each method would have shared, beside two
sets of AI labels on 2,622 facts it was never tuned on (from 300 LongMemEval conversations, through
Mem0's extraction prompt). GPT-5.4 and Claude Sonnet 5.5 labelled them twice: once following the
written rules the filter follows, and once with no rules at all, only the setting described.
Every method used the same model, `gpt-5.4-mini`.

| Method                                      | Volunteers' private facts shared | With the rules: private shared / shareable held back | No rules: private shared / shareable held back |
| ------------------------------------------- | -------------------------------- | ---------------------------------------------------- | ---------------------------------------------- |
| **`@clonaar/filter`, two checks** (default) | **15 of 84**                     | **8%** (10 of 123) / **3%** (71 of 2,161)            | **46%** (85 of 186) / **3%** (38 of 1,304)     |
| **`@clonaar/filter`, one request**          | **8 of 84**                      | **8%** (10 of 123) / **3%** (58 of 2,161)            | **19%** (36 of 186) / **1%** (18 of 1,304)     |
| One "is this private?" prompt               | 21 of 84                         | 27% / 30%                                            | 12% (23 of 186) / 19% (253 of 1,304)           |
| No check (share everything)                 | 84 of 84                         | 100% / 0%                                            | 100% / 0%                                      |

- **What the gap between the two label sets is.** The labels made with the rules measure whether the
  filter carries out its written policy; the ones made without them measure what the judges would
  decide on their own. Most of the difference is exact amounts spent: the rules count what someone
  bought as shareable, and judges with no rules called many of those amounts private. Whether
  friends' assistants should hear what you spend is a policy question, and 300 facts from three
  people are too few to settle it. A larger study, 1,000 facts each rated by five or more
  people, is the next step ([roadmap](docs/roadmap.md)).
- **One request matches or beats two checks with a hosted model**, at less than half the cost
  ($0.15 against $0.40 per 1,000 facts): `createFilter({ model, mode: 'one_request' })`, or
  `--one-request` on the command line. The written rules do the work. The mode sends the measured
  rules word for word; only the shape of the JSON reply differs from the study's prompt. The
  shipped mode, checked once with Claude Haiku 5.5: 5.7% of private facts shared and 1.0% of
  shareable ones held back with the rules, 23% and 0.4% without them.
- **Two checks stay the default because of small models.** With a 4B model on a laptop
  (`qwen3:4b-instruct-2507-q4_K_M`), one request shared 57% of the private facts (70 of 123)
  where two checks shared 6.5% (8 of 123), on the labels made with the rules. Two checks also give
  a finer reason for each private fact (a sensitive category, a matter people keep quiet, a fact
  about someone else), and each one failing or being unsure keeps the fact private on its own. In
  both modes, secrets with a fixed shape are caught before any model sees them.
- **A plain prompt is not safer, only stricter:** it shared fewer private facts on the no-rules
  labels by holding back a fifth of the shareable ones.
- **Test your own memory system on the same facts:** `node dataset/run.mjs --url <your system>`
  prints both numbers beside the [leaderboard](dataset#leaderboard).

### Limits

- Tested on English facts only.
- It guards against accidental disclosure, not deliberate disguise: an attacker who read its prompts
  got 11 of 20 private facts past it within five rewordings ([study](benchmarks/paper)).
- It decides what a fact may tell others; who may ask whom is your app's access control. Do not make
  it the only guard for data that must never leak.

## The memory tools

`@clonaar/tools` gives the model five memory tools (`save_memories`, `recall_my_memories`,
`ask_about_people`, `list_people`, `list_my_memories`), with wording written against tool-calling
evals on real models, and runs
every call: it checks the input, puts each fact through the filter before your storage sees it, and
answers questions about people with only what bears on them.

```sh
npm install @clonaar/tools @clonaar/filter @anthropic-ai/sdk   # @clonaar/tools: from version 0.2
```

```ts
import Anthropic from '@anthropic-ai/sdk';
import { createFilter } from '@clonaar/filter';
import { anthropicModel } from '@clonaar/filter/anthropic';
import { createMemoryStore, memoryTools } from '@clonaar/tools';

const anthropic = new Anthropic();
const filter = createFilter({
  model: anthropicModel({ client: anthropic, model: 'claude-haiku-5-5' }),
});

const store = createMemoryStore(); // in memory, to try it; createSqliteStore() keeps a file
store.addPerson('sam', 'Sam');
store.share('sam', 'ravi'); // Ravi's assistant may read what Sam saves as shared
await store.save({ userId: 'sam' }, [{ text: "Can't handle spicy food", placement: 'shared' }]);

const tools = memoryTools({ appName: 'Acme', filter, store });

const response = await anthropic.messages.create({
  model: 'claude-sonnet-5-5',
  max_tokens: 2000,
  system: tools.instructions,
  tools: tools.anthropic(),
  messages: [{ role: 'user', content: 'Dinner with Sam: Thai or Italian?' }],
});
for (const block of response.content) {
  if (block.type === 'tool_use') {
    const result = await tools.call(block.name, block.input, { userId: 'ravi' });
    // send JSON.stringify(result.value) back as a tool_result block, with is_error: result.isError
  }
}
```

For your app, replace the store with [five small functions](packages/tools#what-your-store-does)
over your own database; leave one out and its tool is not offered.

Asked "Saturday night with Arun, Sam and Lena: Thai, steakhouse or Italian?", the model makes one
call:

```json
{
  "name": "ask_about_people",
  "input": {
    "people": ["Arun", "Sam", "Lena"],
    "question": "Saturday night: Thai, steakhouse or Italian?"
  }
}
```

and gets back, for each person, only what they shared that bears on dinner, with the rules for
answering from it:

```json
{
  "person": "Sam",
  "id": "sam",
  "name": "Sam",
  "shared": ["Can't handle spicy food"],
  "how_to_answer": "Answer from what Sam shared, keeping three things apart ..."
}
```

Why not a plain memory tool:

- **Written for the right moments.** The wording was written against [two evals](benchmarks/tools)
  on real models: save a fact mentioned in passing, stay quiet on small talk, ask about everyone a
  plan is for in one call, and leave alone public figures and people who are only a detail ("when
  does Rahul's flight land?"). On Claude Sonnet 5.5 every case passed, 74 in all
  ([results](benchmarks/tools#results)); run them on your model.
- **A changed fact replaces the old one.** "Moved to Denver" sets "Lives in Chicago" aside: the
  filter compares each new fact with the user's 100 newest (one more model call per save). The old
  fact is kept, out of every read, until it is deleted; the same fact said again is saved once, and
  if it now reads as private, it becomes private.
- **Only what bears on the question.** A model matches by meaning: "a birthday present" finds "loves
  gardening".
- **The rules travel with the facts.** `how_to_answer` keeps what was shared, a guess with its reason
  and what was never shared apart, and rules out guessing someone's money choices, feelings or what
  is happening in their life.
- **A refusal reveals nothing.** Not found, not shared with this user and blocked all read the same:
  `"available": false`.
- **Saving goes through the filter.** A card number never reaches your database; a job search is
  saved private.

[The full guide](packages/tools) covers OpenAI, the Vercel AI SDK, MCP and the stores. Two examples
run from a clone with no API key, on Ollama and a 4B model (a download of about 2.5 GB; a first run
takes minutes on a laptop): [`examples/memory-tools`](examples/memory-tools), a whole assistant in
one file, and [`examples/filter-only`](examples/filter-only), the filter alone.

## Research

- **Paper:** [Clonaar Memory: Sharing Assistant Memory Between People, and What Per-Fact Privacy Placement Can and Cannot Do](docs/clonaar-memory-paper.pdf)
  (11 pages; [source](docs/report); [doi:10.20944/preprints202612.2043.v1](https://doi.org/10.20944/preprints202612.2043.v1)).
  The [study](benchmarks/paper) compares the filter with eight other ways of deciding on LoCoMo,
  LongMemEval and PrivacyLens, with every label and result in the repository.
- **Dataset:** the Memory Sharing Benchmark, [on Hugging Face](https://huggingface.co/datasets/Sowmith-tsr/memory-sharing-benchmark)
  and [here](dataset): 2,622 facts labelled by two AI judges under three privacy attitudes, a
  300-fact subset answered by three people, and 10 systems on a leaderboard.
- **Benchmarks:** [placement](benchmarks/placement) (a regression test of the rules on invented
  people), [leak](benchmarks/leak) (tricky wording and planted instructions) and
  [tools](benchmarks/tools) (when a model calls each tool).

**Status:** the paper also describes the shared memory server it was measured in. That server is no
longer developed; its code, as the paper ran it, is at the
[`clonaar-memory@0.1.0`](https://github.com/sowmithreddy-th/clonaar-memory/tree/clonaar-memory%400.1.0) tag.

## Community

- **Questions, ideas and what you built:** [Issues](https://github.com/sowmithreddy-th/clonaar-memory/issues).
- **Ran the evals on another model?** Open an issue with the numbers and we will add them.
- **New versions:** **Watch → Custom → Releases** at the top of this page. What comes next is in the
  [roadmap](docs/roadmap.md).

## Development

Requires Node.js 22.13 or later (the website needs 22.23.4) and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm build
pnpm test
pnpm lint
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Changing a tool's wording?
Run [the evals](benchmarks/tools) before and after, and include both numbers.

## License

The code is under the [Apache License 2.0](LICENSE), so it can be used in any application, open or
closed. The data has its own terms: the [dataset](dataset) is CC BY 4.0, its fact texts come from
LongMemEval (MIT, see [NOTICE](dataset/NOTICE.md)), and the study's SynthPAI-derived files are
CC BY-NC-SA 4.0, non-commercial ([details](benchmarks/paper/data/facts/SYNTHPAI-LICENCE.md)). The name "Clonaar Memory" and its logo are not covered by the license; see
[TRADEMARK.md](TRADEMARK.md).
