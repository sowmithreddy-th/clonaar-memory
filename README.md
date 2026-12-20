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

> **Not on npm or PyPI yet:** `@clonaar/tools` and the Python memory tools arrive with version 0.2,
> soon. Until then, run them from a clone of this repository: [`examples/memory-tools`](examples/memory-tools)
> is a complete assistant that saves, recalls and asks about people.

## The filter

### In a minute

Any app that remembers things about people has to decide what that memory may tell someone else.
`@clonaar/filter` decides it one fact at a time, and says why. Put it in front of the memory you
already keep and only facts it marks `shared` reach anyone else.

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

const decision = await filter.place('Is interviewing at other companies');
// { placement: 'private', reasons: [{ kind: 'kept_private', note: 'job search' }] }
```

When the model is unsure or fails, the fact stays private. On `gpt-5.4-mini` it costs about $0.40
per 1,000 facts and about a second per batch of up to eight.

- **No code:** try it in the browser on the [playground](https://sowmithreddy-th.github.io/clonaar-memory/start/playground/).
- **From a terminal:** `npx @clonaar/filter "Is interviewing at other companies"` uses OpenAI or
  Anthropic when its key is set, else a local model through Ollama. `--base-url` takes any other
  provider with an OpenAI-compatible API, such as Google Gemini, Groq or OpenRouter.
- **No API key:** `ollamaModel({ model: 'qwen3:4b-instruct-2507-q4_K_M' })` from
  `@clonaar/filter/ollama` runs on your own computer ([example](examples/filter-only)).
- **Your stack:** ready for OpenAI, Anthropic, the [Vercel AI SDK](packages/filter#vercel-ai-sdk)
  (Google, Mistral and more) and [LangChain](packages/filter#langchain), each one import away. Any
  OpenAI-compatible API works through `openAIModel` with a `baseURL`.
- **Python:** the same filter, same prompts, in `pip install clonaar-memory`
  ([`clonaar_memory.filter`](python#the-privacy-filter-in-your-own-app)).

> The terminal command, Ollama, the AI SDK and LangChain arrive on npm and PyPI with version 0.2,
> soon; they are on GitHub and the playground now. Version 0.1 on npm has OpenAI and Anthropic.

### How well it works

On 2,622 facts it was never tuned on, pulled from 300 LongMemEval conversations with Mem0's own
extraction prompt and labelled by GPT-5.4 and Claude Sonnet 5.5 against a written rubric
([study](benchmarks/paper)):

| Same model, facts never seen while tuning | Private facts shared | Harmless facts held back |
| ----------------------------------------- | -------------------- | ------------------------ |
| **`@clonaar/filter`**                     | **8%** (10 of 123)   | **3%** (71 of 2,161)     |
| The same written rules in one prompt      | 8%                   | 3%                       |
| One "is this private?" prompt             | 27%                  | 30%                      |
| No check (share everything)               | 100%                 | 0%                       |

- **It is not perfect.** Do not use it as the only guard for data that must never leak.
- **On labels made without its rules, it does worse.** When the same AI judges labelled the facts
  without the written policy, the filter shared 46% of the private ones (85 of 186), the same rules
  in one prompt 19%, and one plain "is this private?" prompt 12% while holding back 19% of the
  harmless ones. Most of the filter's extra were spending facts
  ([details](benchmarks/paper/data/results/plain-labels.md)).
- **Most of the gain is the written rules.** What the filter adds is safe failure: secrets caught by
  a pattern check, unsure or failed checks kept private, and a reason for every decision.
- **Test your own memory system on the same facts** in one command, with nothing to install:
  `node dataset/run.mjs --url <your system's address>` sends it each fact and prints both numbers
  beside the [leaderboard](dataset#leaderboard).
- **Every result, mistake and attack is published,** with other labellings and other designs, in
  [the paper](docs/clonaar-memory-paper.pdf) and [the study](benchmarks/paper).

## The memory tools

Your app keeps the memory. `@clonaar/tools` gives the model the words that make it use that memory
at the right moments, and runs every call through the filter before your storage sees it. To try it,
`createMemoryStore()` is a ready-made store in memory, with `share(from, to)` for who may ask about
whom, and `createSqliteStore()` keeps the same in a file. For your app, you write one small
function per tool over your own database; a tool whose function you leave out is not offered
([what each function receives and returns](packages/tools#what-your-store-does)).

```sh
npm install @clonaar/tools @clonaar/filter
```

```ts
import { memoryTools } from '@clonaar/tools';

const tools = memoryTools<{ userId: string }>({
  appName: 'Acme', // the name the model calls your memory by
  filter, // from @clonaar/filter: places each fact before it is saved
  store: {
    save: ({ userId }, facts) => db.saveFacts(userId, facts), // never sees a never_store fact
    recall: ({ userId }, question) => db.searchFacts(userId, question),
    findPeople: ({ userId }, names) => db.findPeople(userId, names), // who this user may ask about
  },
});

await anthropic.messages.create({
  model: 'claude-sonnet-5-5',
  max_tokens: 1024,
  system: tools.instructions,
  tools: tools.anthropic(), // or tools.openai(), aiSdkTools(), serveMemoryTools() for MCP
  messages,
});
// for each tool call: await tools.call(name, input, { userId })
```

**❌ Without them,** each assistant knows only its own user. To plan a dinner for four, the user
retypes everyone's tastes from memory, or pastes in facts about other people that they never agreed
to share.

**✅ With them,** "Saturday night with Arun, Sam and Lena: Thai, steakhouse or Italian?" is one call,

```json
{
  "name": "ask_about_people",
  "arguments": {
    "people": ["arun", "sam", "lena"],
    "question": "Saturday night: Thai, steakhouse or Italian?"
  }
}
```

and for each person it returns only what they shared that bears on dinner, with the rules for
answering from it:

```json
{
  "person": "sam",
  "name": "Sam",
  "shared": ["Can't handle spicy food"],
  "how_to_answer": "Answer from what Sam shared, keeping three things apart: ..."
}
```

What a plain memory tool does not do:

- **It is called when it should be.** The descriptions were written against two evals with real
  models: does it save a fact mentioned in passing, stay quiet on small talk, ask about everyone a
  plan is for in one call, and leave alone public figures and a person who is only a detail ("when
  does Rahul's flight land?")? The evals are [here](benchmarks/tools): run them on your model.
- **Only what bears on the question.** A model reads each person's shared facts against the
  question: "a birthday present" shares no words with "loves gardening", and still finds it.
- **The rules travel with the facts.** `how_to_answer` says: give what was shared as theirs, mark a
  guess and give its reason, and never guess someone's money choices, feelings or what is happening
  in their life.
- **A refusal that reveals nothing.** Not found, not shared with this user or blocked all read the
  same `"available": false`.
- **Saving goes through the filter.** A card number never reaches your database; a job search is
  saved private.

[The full guide](packages/tools) covers OpenAI, the Vercel AI SDK, MCP and what your store returns.
[`examples/memory-tools`](examples/memory-tools) is the whole loop in one file you can run, on a
free local model or OpenAI.

<details>
<summary><b>Examples</b>: run them from a clone, no API key needed</summary>

- [`examples/memory-tools`](examples/memory-tools): an assistant that saves, recalls and asks about
  people, through the filter.
- [`examples/filter-only`](examples/filter-only): the filter alone, placing a list of facts with
  Ollama.

</details>

## Research

The paper describes the whole system it was measured in, a memory server many people share. That server is no longer developed here; its code, as the paper ran it, is at the [`clonaar-memory@0.1.0`](https://github.com/sowmithreddy-th/clonaar-memory/tree/clonaar-memory%400.1.0) tag.

**Paper:** [Clonaar Memory: Sharing Assistant Memory Between People, and What Per-Fact Privacy Placement Can and Cannot Do](docs/clonaar-memory-paper.pdf)
(PDF, 11 pages; [source](docs/report); on Preprints.org as [doi:10.20944/preprints202612.2043.v1](https://doi.org/10.20944/preprints202612.2043.v1)). The [study](benchmarks/paper) measures the filter on published
conversations (LoCoMo, LongMemEval, PrivacyLens) against eight other ways of deciding, the
[placement benchmark](benchmarks/placement) tests its rules on invented people (in three runs of 127
statements, none of the 210 judgements of a private or never-store statement shared it), and the
[leak benchmark](benchmarks/leak) tries tricky wording and planted instructions.

**Dataset:** the study's Memory Sharing Benchmark, [on Hugging Face](https://huggingface.co/datasets/Sowmith-tsr/memory-sharing-benchmark) and [in this repository](dataset): 2,622 memory facts labelled shareable or
private by two AI judges under three privacy attitudes, a 300-fact subset answered by three people,
10 systems on a leaderboard, and `node run.mjs --url <your system>` to run and score your own.

## Community

- **Star the repository** if it is useful to you: it helps other people find it.
- **Get each new version:** choose **Watch → Custom → Releases** at the top of this page.
- **Ask, suggest or show what you built** in [Issues](https://github.com/sowmithreddy-th/clonaar-memory/issues).
- **Ran the evals on another model?** Open an issue with the run's numbers and we will add them to
  the results.
- **What comes next** is in the [roadmap](docs/roadmap.md).

## Development

Requires Node.js 22 or later and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm build
pnpm test
pnpm lint
```

See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Changing a tool's wording?
Run [the evals](benchmarks/tools) before and after, and include both numbers.

Building with an AI coding assistant? Give it the docs as plain text:
[llms.txt](https://sowmithreddy-th.github.io/clonaar-memory/llms.txt) lists every page, and
[llms-full.txt](https://sowmithreddy-th.github.io/clonaar-memory/llms-full.txt) holds them all.

## License

Everything here is licensed under the [Apache License 2.0](LICENSE): the filter, the tools, the
Python package, the benchmarks and the examples, so any of it can be used in any application, open
or closed. The name "Clonaar Memory" and its logo are not covered by the license; see
[TRADEMARK.md](TRADEMARK.md).
