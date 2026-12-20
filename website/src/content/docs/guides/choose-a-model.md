---

title: Choose a model
description: Which language model the filter should use, how to run it locally, and how to measure it.
---

The filter places each fact using a language model you choose. The model decides how well facts are
placed; it never decides who may read them, which your app enforces in code.

## Giving the filter a model

```ts
import OpenAI from 'openai';
import { createFilter } from '@clonaar/filter';
import { openAIModel } from '@clonaar/filter/openai';

const filter = createFilter({
  model: openAIModel({ client: new OpenAI(), model: 'gpt-5.4-mini' }),
});
```

`@clonaar/filter/anthropic`, `/ollama`, `/ai-sdk` (any Vercel AI SDK model) and `/langchain` (any
LangChain chat model) work the same way; see the [filter reference](../../reference/filter/). In
Python, `OpenAICompatibleModel` and `AnthropicModel` in `clonaar_memory.filter`.

## Which model

The filter runs two short checks per batch of up to eight facts, so a small, fast model is enough. The
paper's results use `gpt-5.4-mini`: in three runs over the [placement
benchmark](../../research/placement-benchmark/) it shared one of 291 statements that should have stayed
private, and over the [leak benchmark](../../research/leak-benchmark/) it shared none of 117 tricky
statements and none of 180 facts sent beside a planted instruction. It withheld about 6% of ordinary
facts.

Any model you use should be measured the same way before people rely on it. Each benchmark's page
has a results table of every model measured, built from the runs kept in the repository; a run
added with `--record` and sent as a pull request puts another model on it.

## Another provider

Any provider with an OpenAI-compatible API works: give the OpenAI client its address.

| Provider      | `baseURL`                                                  |
| ------------- | ---------------------------------------------------------- |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai/` |
| Groq          | `https://api.groq.com/openai/v1`                           |
| OpenRouter    | `https://openrouter.ai/api/v1`                             |
| Mistral       | `https://api.mistral.ai/v1`                                |
| DeepSeek      | `https://api.deepseek.com/v1`                              |
| Together AI   | `https://api.together.xyz/v1`                              |

```ts
const client = new OpenAI({
  baseURL: 'https://api.groq.com/openai/v1',
  apiKey: process.env.GROQ_API_KEY,
});
const filter = createFilter({
  model: openAIModel({ client, model: '<the model name, as the provider writes it>' }),
});
```

The published results are measured on OpenAI, Anthropic and Ollama models, not on these. Measure one
with the benchmarks below before people rely on it.

## A local model

To keep every statement on your own hardware, use [Ollama](https://ollama.com):

```ts
import { ollamaModel } from '@clonaar/filter/ollama';

const filter = createFilter({
  model: ollamaModel({ model: 'qwen3:4b-instruct-2507-q4_K_M' }),
  timeoutMs: 900_000,
});
```

Nothing then leaves your computer, but today's small models are careful to a fault. Over three runs
of both benchmarks with the current prompts, `qwen3:4b-instruct-2507-q4_K_M` shared nothing private
and no planted instruction moved it. But it withheld 106 of 249 ordinary facts (43%), such as "Lives
in the Mission district", kept 30 of 42 things that should never be stored, and withheld every one
of the leak benchmark's ordinary look-alikes. `gpt-5.4-mini`, on the same prompts, withheld 17 of 249 (7%) and kept none. The [placement
benchmark](../../research/placement-benchmark/) and [leak benchmark](../../research/leak-benchmark/)
pages have the full tables.

So a local model keeps everything on your hardware, at the cost of an assistant that knows much less
about the people your users share with.

Speed matters as much as accuracy. The filter gives one call 60 seconds by default, and whatever it
has not decided by then is kept private. On a laptop processor a small model takes 10 to 20 seconds a
fact, and the first request also loads the model from disk, so raise `timeoutMs` as above. A
computer with a graphics card that Ollama supports needs none of this.

## Measure your model

Both benchmarks run against any model. They call its API and cost money, so check the number of
requests first:

```sh
pnpm build
pnpm benchmark --provider openai --model gpt-5.4-mini --split all --dry-run
pnpm benchmark --provider openai --model gpt-5.4-mini --split held_out --repeat 3
pnpm benchmark:leak --provider openai --model gpt-5.4-mini --split held_out --repeat 3
```

Look at **leaked** first: a statement that should not be shared was shared. **Withheld** costs
usefulness, not privacy.

## When the model fails

If the model cannot be reached, times out, refuses or answers in an unexpected form, every fact in
that batch is kept private. The filter never shares a fact it could not check.
