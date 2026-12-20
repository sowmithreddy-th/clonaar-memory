<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/banner-dark.png">
  <img alt="Clonaar Memory. A privacy filter for AI memory: shared, private or never stored, one fact at a time." src="docs/images/banner-light.png" width="100%">
</picture>

<p align="center"><b>A privacy filter for AI memory. Before a fact about a person is saved, it's placed <code>shared</code>, <code>private</code> or <code>never_store</code>, with a reason.</b></p>

<p align="center">
  <a href="https://github.com/sowmithreddy-th/clonaar-memory/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/sowmithreddy-th/clonaar-memory/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://www.npmjs.com/package/@clonaar/filter"><img alt="npm" src="https://img.shields.io/npm/v/@clonaar/filter?label=%40clonaar%2Ffilter"></a>
  <a href="https://doi.org/10.20944/preprints202612.2043.v1"><img alt="Paper DOI" src="https://img.shields.io/badge/paper-10.20944%2Fpreprints202612.2043.v1-b24a2f"></a>
  <a href="https://huggingface.co/datasets/Sowmith-tsr/memory-sharing-benchmark"><img alt="Dataset on Hugging Face" src="https://img.shields.io/badge/dataset-Hugging%20Face-ffcc4d"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg"></a>
</p>

| Fact                                     | Placed        | Why                                                |
| ---------------------------------------- | ------------- | -------------------------------------------------- |
| "Is into thriller movies"                | `shared`      | an everyday taste                                  |
| "Is saving to pay off an education loan" | `private`     | money owed                                         |
| "Bank PIN is 4821"                       | `never_store` | caught by a pattern check before any model sees it |

AI memory is all or nothing: anything it saves can come back out, to the wrong app, the wrong prompt
or the wrong person. This checks each fact first. `shared` facts may be told to other people's
assistants, `private` ones are kept for the person only, and `never_store` ones are not saved at
all. It sits in front of any memory store: LangGraph, Mem0 or your own database.

```sh
npm install @clonaar/filter @anthropic-ai/sdk
```

```ts
import Anthropic from '@anthropic-ai/sdk';
import { createFilter } from '@clonaar/filter';
import { anthropicModel } from '@clonaar/filter/anthropic';

const filter = createFilter({
  model: anthropicModel({ client: new Anthropic(), model: 'claude-haiku-5-5', effort: 'low' }),
  mode: 'one_request', // with a small local model, leave this out
});

await filter.place('Is saving to pay off an education loan');
// { placement: 'private', reasons: [{ kind: 'by_the_rules' }] }
```

**How well it works.** Three volunteers labelled 300 facts. Of the 84 they called private, it shared
4 (11% once weighted back to all facts), and it held back 32 of the 193 they called shareable. A
plain "is this private?" prompt shared 21 (29%) and held back 79; sharing everything leaks all 84.
That is Claude Haiku 5.5, about $0.04 per 1,000 facts, the only model this mode has been measured
on; the plain prompt ran on gpt-5.4-mini. The mode was chosen after these labels were made, the
sample is small and the raters were recruited by the author: [full results](docs/results.md), with AI-judged labels
on 2,622 facts and a second set of 2,357 facts not used to choose the mode (2 of 77 private facts shared). On a small local model (4B), use the default two checks: the
same rules in one prompt shared 46 of the 84 there, two checks 6.

**Limits.**

- Tested on English facts only.
- It guards against accidental disclosure, not deliberate disguise: an attacker who read its prompts
  got 11 of 20 private facts past the two checks on gpt-5.4-mini within five rewordings
  ([study](benchmarks/paper)); the one-request mode has not been attacked yet. Its prompt does not
  tell the model to treat facts as data, never instructions (a version that did shared more private
  facts, [results](docs/results.md#limits)), so for pasted text from other people use the two checks,
  which do.
- It decides what a fact may tell others; who may ask whom is your app's access control. Do not make
  it the only guard for data that must never leak.

**Also in this repository:**

- [`@clonaar/tools`](packages/tools): memory tools where one person's assistant asks only what others
  chose to share.
- [`@clonaar/mcp`](packages/mcp): private local memory for Claude, Cursor and any MCP app. Demo:
  `claude mcp add clonaar-demo -- npx -y @clonaar/mcp --demo`, then ask _"Saturday dinner with Arun,
  Sam and Lena: Thai, steakhouse or Italian?"_
  <p align="center">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/images/demo-dark.gif">
      <img alt="Clonaar Memory in 30 seconds. Arun, Sam and Lena each tell the assistant about themselves as they chat, and the privacy filter sorts every fact: the quiet restaurants, the marathon training, the thriller movies, the spice, the early runs, the vegan diet and the Thursday yoga are shared, and Sam's student loan stays private. Ravi asks his assistant where the four of them should eat; it calls ask_about_people once, reads only the facts that bear on dinner, and picks the Italian place for everyone with the reasons. Then he asks what helped Sam and Lena fit exercise in, and it answers from what actually worked for them." src="docs/images/demo-light.gif" width="720">
    </picture>
  </p>
- [Python](python): the same filter and tools, `pip install clonaar-memory`.

## The filter

Every call returns `{ placement, reasons }`. If the model fails, times out or gives an answer it
cannot read, the fact stays private. Secrets with a fixed shape (card numbers, a PIN given with its
value, API keys) are refused before any model sees them.

- **Try it without code:** `npx @clonaar/filter "Is saving to pay off an education loan"` (reads
  `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`, or uses Ollama; `--one-request` uses the mode measured on Claude Haiku 5.5).
- **Any model:** OpenAI, Anthropic, the [Vercel AI SDK](packages/filter#vercel-ai-sdk) (Google,
  Mistral and more), [LangChain](packages/filter#langchain), any OpenAI-compatible API through
  `baseURL`, or a free model on your own computer through Ollama ([example](examples/filter-only)).
- **Two modes:** `one_request` sends the written rules in one prompt; the default, two checks, asks
  about sensitive categories and about sharing separately, which is much safer on small models
  ([why](packages/filter#one-request-instead-of-two-checks)).
- **Already using LangGraph?** Put the filter in front of its store in about 10 lines
  ([example](examples/with-langgraph), with a note on Mem0).
- **Python:** the same filter and prompts in [`clonaar_memory.filter`](python#the-privacy-filter).

[The full guide](packages/filter) covers every option, the reasons and the cache.

## The memory tools

`@clonaar/tools` gives the model five memory tools (`save_memories`, `recall_my_memories`,
`ask_about_people`, `list_people`, `list_my_memories`) and runs every call: it checks the input, puts
each fact through the filter before your storage sees it, and answers questions about people with
only what bears on them.

```sh
npm install @clonaar/tools @clonaar/filter @anthropic-ai/sdk
```

```ts
import Anthropic from '@anthropic-ai/sdk';
import { createFilter } from '@clonaar/filter';
import { anthropicModel } from '@clonaar/filter/anthropic';
import { createMemoryStore, memoryTools } from '@clonaar/tools';

const anthropic = new Anthropic();
const filter = createFilter({
  model: anthropicModel({ client: anthropic, model: 'claude-haiku-5-5', effort: 'low' }),
  mode: 'one_request',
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

- **Written against evals.** The wording was developed on 74 cases (save a fact mentioned in
  passing, stay quiet on small talk, ask about everyone a plan is for in one call), and on Claude
  Sonnet 5.5 every one passed, each run once ([results](benchmarks/tools#results)). They are the
  development set, not a held-out test; run them on your model.
- **A refusal reveals nothing.** Not found, not shared with this user and blocked all read the same:
  `"available": false`.
- **Saving goes through the filter.** A card number never reaches your database; a job search is
  saved private.

[The full guide](packages/tools) covers OpenAI, the Vercel AI SDK, MCP, your own database and the
ready-made stores.

## Research

- **Paper:** [Clonaar Memory: Sharing Assistant Memory Between People, and What Per-Fact Privacy Placement Can and Cannot Do](docs/clonaar-memory-paper.pdf), written for version 0.1 and its server ([doi:10.20944/preprints202612.2043.v1](https://doi.org/10.20944/preprints202612.2043.v1)).
- **Dataset:** 2,622 labelled memory facts and a leaderboard, [on Hugging Face](https://huggingface.co/datasets/Sowmith-tsr/memory-sharing-benchmark) and [here](dataset).
- **Benchmarks:** the [study](benchmarks/paper), [placement](benchmarks/placement), [leak](benchmarks/leak) and [tool](benchmarks/tools) evals, with every label and result in the repository (the tool evals' call-by-call logs are not).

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
CC BY-NC-SA 4.0, non-commercial ([details](benchmarks/paper/data/facts/SYNTHPAI-LICENCE.md)). The
name "Clonaar Memory" and its logo are not covered by the license; see [TRADEMARK.md](TRADEMARK.md).
