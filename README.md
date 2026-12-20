<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/banner-dark.png">
  <img alt="Clonaar Memory. Your AI knows you. Now it can know your people." src="docs/images/banner-light.png" width="100%">
</picture>

<p align="center"><b>Open-source tools that let an AI assistant use what the people in your life chose to share, and keep everything else private.</b></p>

<p align="center">
  <a href="https://sowmithreddy-th.github.io/clonaar-memory/start/playground/"><b>Try the filter in your browser</b></a> ·
  <a href="#the-filter">The filter</a> ·
  <a href="#the-memory-tools">The memory tools</a> ·
  <a href="benchmarks/tools">Tool evals</a> ·
  <a href="docs/clonaar-memory-paper.pdf">Paper</a> ·
  <a href="https://huggingface.co/datasets/Sowmith-tsr/memory-sharing-benchmark">Dataset</a>
</p>

<p align="center">
  <a href="https://github.com/sowmithreddy-th/clonaar-memory/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/sowmithreddy-th/clonaar-memory/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://www.npmjs.com/package/@clonaar/filter"><img alt="npm" src="https://img.shields.io/npm/v/@clonaar/filter?label=%40clonaar%2Ffilter"></a>
  <a href="https://pypi.org/project/clonaar-memory/"><img alt="PyPI" src="https://img.shields.io/pypi/v/clonaar-memory"></a>
  <a href="https://doi.org/10.20944/preprints202612.2043.v1"><img alt="Paper DOI" src="https://img.shields.io/badge/paper-10.20944%2Fpreprints202612.2043.v1-b24a2f"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg"></a>
</p>

The internet solved access: every product, place and answer is one search away. What it hasn't
solved is **choosing**, and most choices aren't yours alone. A meal everyone at the table will love.
A gift that feels made for them. A trip that fits everyone. A big decision, weighed the way the
people you trust would weigh it. Your AI can list a hundred options, but it doesn't know the people
you're choosing with, so the hard part is still yours.

When those people use the same assistant, each of them tells it what they like, what they avoid and
how they decide. But memory is all or nothing: letting it answer one person from another's memory
would hand over their health, money and worries too.

**Clonaar Memory is for developers building that assistant.** It gives it the two missing pieces, as
libraries for TypeScript and Python:

- **A privacy filter** that sorts every fact as it is saved. "Loves gardening" and "is into
  thriller movies" can be shared, "is job hunting" stays private, and a card number is never stored.
- **Memory tools tested on real models**, so the assistant saves, recalls and asks about people at
  the right moments, and answers from what they shared: their own words as theirs, a guess marked as
  a guess, with its reason.

You bring the app, the storage and the model, which can be a free one on your own computer. Nothing
here is a hosted service or an app to install.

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

Sam's student loan is never read, and no one learns why someone could not be asked.

**Who it is for:** saving and recalling work in any assistant. Asking about people needs people who
know each other in your app (a family, a team, a group chat, friends); `createMemoryStore()` gives
you that in one call to try it, before you connect your own database.

## What is in this repository

| Package                                | What it does                                                                                                                                                                             |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@clonaar/filter`](packages/filter)   | Places each fact as `shared`, `private` or `never_store`, with a reason, and fails safe                                                                                                  |
| [`@clonaar/tools`](packages/tools)     | `save_memories`, `recall_my_memories`, `ask_about_people`, `list_people`, `list_my_memories`: tested wording, your storage ([what your store does](packages/tools#what-your-store-does)) |
| [`clonaar-memory`](python) (Python)    | Both of the above for Python apps: the same words, checks, results and stores                                                                                                            |
| [`benchmarks/tools`](benchmarks/tools) | The evals the tool wording was written against: run them on your model and your changes                                                                                                  |
| [`dataset`](dataset)                   | 2,622 labelled memory facts and a leaderboard: test your own memory system in one command                                                                                                |

> **Coming in version 0.2:** `@clonaar/tools`, the Python filter and tools, the terminal command and
> the Ollama, AI SDK and LangChain adapters are here on GitHub and reach npm and PyPI with 0.2, soon.
> Until then, run them from a clone: [`examples/memory-tools`](examples/memory-tools) is a complete
> assistant. Version 0.1 on npm has the filter, with OpenAI and Anthropic.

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

(await filter.place('Loves thriller movies')).placement; // 'shared'
(await filter.place('Bank PIN is 4821')).placement; // 'never_store', the model is never asked

await filter.place('Is interviewing at other companies');
// { placement: 'private', reasons: [{ kind: 'kept_private', note: 'job search' }] }
```

If the model is unsure or fails, the fact stays private. On `gpt-5.4-mini` it costs about $0.40 per
1,000 facts and about a second per batch of up to eight.

- **Try it without code** on the [playground](https://sowmithreddy-th.github.io/clonaar-memory/start/playground/),
  or from a terminal: `npx @clonaar/filter "Is interviewing at other companies"`.
- **Any model:** OpenAI, Anthropic, the [Vercel AI SDK](packages/filter#vercel-ai-sdk) (Google,
  Mistral and more), [LangChain](packages/filter#langchain), any OpenAI-compatible API through
  `baseURL`, or a free model on your own computer through Ollama ([example](examples/filter-only)).
- **Python:** the same filter and prompts in [`clonaar_memory.filter`](python#the-privacy-filter).

### How well it works

On 2,622 facts it was never tuned on, taken from 300 LongMemEval conversations with Mem0's extraction
prompt and labelled by GPT-5.4 and Claude Sonnet 5.5 against a written rubric
([study](benchmarks/paper)):

| Method (same model, unseen facts)    | Private facts shared | Harmless facts held back |
| ------------------------------------ | -------------------- | ------------------------ |
| **`@clonaar/filter`**                | **8%** (10 of 123)   | **3%** (71 of 2,161)     |
| The same written rules in one prompt | 8%                   | 3%                       |
| One "is this private?" prompt        | 27%                  | 30%                      |
| No check (share everything)          | 100%                 | 0%                       |

- **Most of the gain is the written rules.** What the filter adds is safe failure: secrets caught by
  a pattern check before any model sees them, unsure or failed checks kept private, and a reason for
  every decision.
- **It is not perfect.** On labels the judges made without its rubric, it shared 46% of the private
  facts (85 of 186, mostly spending facts), where one plain prompt shared 12%
  ([details](benchmarks/paper/data/results/plain-labels.md)). Do not make it the only guard for data
  that must never leak.
- **Test your own memory system on the same facts:** `node dataset/run.mjs --url <your system>`
  prints both numbers beside the [leaderboard](dataset#leaderboard).

## The memory tools

`@clonaar/tools` gives the model five memory tools (`save_memories`, `recall_my_memories`,
`ask_about_people`, `list_people`, `list_my_memories`) with wording tested on real models, and runs
every call: it checks the input, puts each fact through the filter before your storage sees it, and
answers questions about people with only what bears on them.

```sh
npm install @clonaar/tools @clonaar/filter
```

```ts
import { createMemoryStore, memoryTools } from '@clonaar/tools';

const store = createMemoryStore(); // in memory, to try it; createSqliteStore() keeps a file
store.addPerson('sam', 'Sam');
store.share('sam', 'ravi'); // Ravi's assistant may read what Sam saves as shared

const tools = memoryTools({ appName: 'Acme', filter, store });

await anthropic.messages.create({
  model: 'claude-sonnet-5-5',
  max_tokens: 1024,
  system: tools.instructions,
  tools: tools.anthropic(), // or tools.openai(), aiSdkTools(), serveMemoryTools() for MCP
  messages,
});
// for each tool call: await tools.call(name, input, { userId: 'ravi' })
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

- **Called at the right moments.** The wording was written against [two evals](benchmarks/tools) on
  real models: it saves a fact mentioned in passing, stays quiet on small talk, asks about everyone a
  plan is for in one call, and leaves alone public figures and people who are only a detail ("when
  does Rahul's flight land?"). Run them on your model.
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
run from a clone with no API key: [`examples/memory-tools`](examples/memory-tools), a whole assistant
in one file, and [`examples/filter-only`](examples/filter-only), the filter alone.

## Research

**Paper:** [Clonaar Memory: Sharing Assistant Memory Between People, and What Per-Fact Privacy Placement Can and Cannot Do](docs/clonaar-memory-paper.pdf)
(11 pages; [source](docs/report); [doi:10.20944/preprints202612.2043.v1](https://doi.org/10.20944/preprints202612.2043.v1)).
The [study](benchmarks/paper) measures the filter on published conversations (LoCoMo, LongMemEval,
PrivacyLens) against eight other ways of deciding; the [placement benchmark](benchmarks/placement)
tests its rules on invented people (in three runs of 127 statements, none of the 210 judgements of a
private or never-store statement shared it); and the [leak benchmark](benchmarks/leak) tries tricky
wording and planted instructions. The paper also describes the shared memory server it was measured
in. That server is no longer developed; its code, as the paper ran it, is at the
[`clonaar-memory@0.1.0`](https://github.com/sowmithreddy-th/clonaar-memory/tree/clonaar-memory%400.1.0) tag.

**Dataset:** the Memory Sharing Benchmark, [on Hugging Face](https://huggingface.co/datasets/Sowmith-tsr/memory-sharing-benchmark)
and [in this repository](dataset): 2,622 memory facts labelled shareable or private by two AI judges
under three privacy attitudes, a 300-fact subset answered by three people, and 10 systems on a
leaderboard.

## Community

- **Questions, ideas and what you built:** [Issues](https://github.com/sowmithreddy-th/clonaar-memory/issues).
- **Ran the evals on another model?** Open an issue with the numbers and we will add them.
- **New versions:** **Watch → Custom → Releases** at the top of this page. What comes next is in the
  [roadmap](docs/roadmap.md).
- **A star** helps other people find the project.

## Development

Requires Node.js 22 or later and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm build
pnpm test
pnpm lint
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Changing a tool's wording?
Run [the evals](benchmarks/tools) before and after, and include both numbers. For an AI coding
assistant, the docs are plain text in [llms.txt](https://sowmithreddy-th.github.io/clonaar-memory/llms.txt)
(every page listed) and [llms-full.txt](https://sowmithreddy-th.github.io/clonaar-memory/llms-full.txt)
(all of them).

## License

Everything here is under the [Apache License 2.0](LICENSE), so any of it can be used in any
application, open or closed. The name "Clonaar Memory" and its logo are not covered by the license; see
[TRADEMARK.md](TRADEMARK.md).
