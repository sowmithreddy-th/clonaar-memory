# @clonaar/filter

Places each statement about a person as `shared`, `private` or `never_store`, so other people's AI
assistants are only told what is meant for them.

> Part of [Clonaar Memory](https://github.com/sowmithreddy-th/clonaar-memory). The API may still
> change before 1.0.

## Try it in a minute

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
(await filter.place('Is saving to pay off an education loan')).placement; // 'private'
(await filter.place('Bank PIN is 4821')).placement; // 'never_store', the model is never asked
```

No API key? Use a model on your own computer; see [Ollama](#ollama-no-api-key).
The same filter is also in Python: `pip install clonaar-memory`, then `from clonaar_memory.filter
import Filter` ([Python guide](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/python#the-privacy-filter)), from version 0.2;
until then `pip install ./python` from a clone.

### From a terminal (version 0.2, coming soon)

With nothing to install:

```sh
npx @clonaar/filter "Is into thriller movies" "Is saving to pay off an education loan" "Bank PIN is 4821"
```

```text
  shared      Is into thriller movies
  private     Is saving to pay off an education loan  (money owed)
  never_store Bank PIN is 4821  (must never be stored)
```

It uses OpenAI when `OPENAI_API_KEY` is set, else Anthropic when `ANTHROPIC_API_KEY` is set,
else a model on this computer through [Ollama](https://ollama.com), so no key and nothing leaves the
machine. `--openai`, `--anthropic` and `--ollama` choose one. Another provider with an
OpenAI-compatible API, such as Google Gemini, Groq, OpenRouter, Mistral or DeepSeek, takes its
address, the model's name and its key in `CLONAAR_MODEL_API_KEY`:

```sh
CLONAAR_MODEL_API_KEY=<your key> npx @clonaar/filter --openai <model name> \
  --base-url https://generativelanguage.googleapis.com/v1beta/openai/ "Is saving to pay off an education loan"
```

Add `--json` for scripts,
or pipe in one fact a line; `--help` lists the rest.

## Placements

| Placement     | Meaning                                    | Example                    |
| ------------- | ------------------------------------------ | -------------------------- |
| `shared`      | The people they share with may be told it  | "Loves gardening"          |
| `private`     | Only the person's own assistant may use it | "Is looking for a new job" |
| `never_store` | It must not be kept at all                 | "Bank PIN is 4821"         |

## Usage

```ts
import Anthropic from '@anthropic-ai/sdk';
import { createFilter, MemoryVerdictCache } from '@clonaar/filter';
import { anthropicModel } from '@clonaar/filter/anthropic';

const filter = createFilter({
  model: anthropicModel({ client: new Anthropic(), model: 'claude-haiku-5-5' }),
  cache: new MemoryVerdictCache(),
});

const decision = await filter.place('Is saving to pay off an education loan');
// { placement: 'private', reasons: [{ kind: 'kept_private', note: 'money owed' }] }
```

`placeMany` places a list of statements about one person in fewer requests.

### Cost and speed

Each batch of up to eight statements takes two model calls, run at the same time: about 1,300
tokens in and 90 out each. On `gpt-5.4-mini` that came to about $0.40 per 1,000 facts and about one
second per call in the [study](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/benchmarks/paper)
(9,286 calls; half within 0.9 seconds, 95% within 1.4; [`cost-latency.md`](https://github.com/sowmithreddy-th/clonaar-memory/blob/main/benchmarks/paper/data/results/cost-latency.md)). A cache skips statements it has already placed, and
secrets caught by the pattern check cost nothing. A small local model is free but slow: 10 to 20
seconds a fact on a laptop processor.

### Models

The Ollama, Vercel AI SDK and LangChain entry points are new in version 0.2.

Each model comes from its own entry point, and needs only the package it names:

| Import                      | Use it with                                                                    | Install alongside   |
| --------------------------- | ------------------------------------------------------------------------------ | ------------------- |
| `@clonaar/filter/openai`    | OpenAI, or any OpenAI-compatible API: Gemini, Groq, OpenRouter, a local server | `openai`            |
| `@clonaar/filter/anthropic` | Claude                                                                         | `@anthropic-ai/sdk` |
| `@clonaar/filter/ollama`    | A model on your own computer, no API key                                       | nothing             |
| `@clonaar/filter/ai-sdk`    | Any provider of the Vercel AI SDK (Google, Mistral, …)                         | `ai`                |
| `@clonaar/filter/langchain` | Any LangChain chat model                                                       | `@langchain/core`   |

For anything else, implement the `ClassifierModel` interface: one method that sends instructions and
statements and returns the reply text.

#### Ollama (no API key)

```ts
import { createFilter } from '@clonaar/filter';
import { ollamaModel } from '@clonaar/filter/ollama';

const filter = createFilter({
  model: ollamaModel({ model: 'qwen3:4b-instruct-2507-q4_K_M' }),
  timeoutMs: 600_000, // a small model on a laptop processor is slow
});
```

It calls Ollama's own API with `fetch`, so it needs no other package and also works in a browser once
Ollama allows the page (`OLLAMA_ORIGINS`). Small local models are careful: they keep more ordinary
facts private than a hosted model does. [Choose a model](https://sowmithreddy-th.github.io/clonaar-memory/guides/choose-a-model/)
has the measurements.

#### Vercel AI SDK

```ts
import { google } from '@ai-sdk/google';
import { createFilter } from '@clonaar/filter';
import { aiSdkModel } from '@clonaar/filter/ai-sdk';

const filter = createFilter({ model: aiSdkModel({ model: google('gemini-2.5-flash') }) });
```

#### LangChain

```ts
import { ChatOpenAI } from '@langchain/openai';
import { createFilter } from '@clonaar/filter';
import { langChainModel } from '@clonaar/filter/langchain';

const filter = createFilter({
  model: langChainModel({ model: new ChatOpenAI({ model: 'gpt-5.4-mini' }) }),
});
```

#### Before saving to your own memory

The filter does not store anything; it decides. Put it in front of whatever memory you already keep
(Mem0, Zep, a database) and save each fact with its placement. With Mem0, pass `infer: false`, so it
keeps the fact as it was placed instead of extracting new facts from it:

```ts
const [decision] = await filter.placeMany([fact]);
if (decision.placement !== 'never_store') {
  await memory.add(fact, {
    userId,
    infer: false,
    metadata: { shareable: decision.placement === 'shared' },
  });
}
```

Then only facts marked shareable go to anyone but their owner.

## How a statement is placed

Two checks run on every statement:

1. **Sensitivity.** Does it touch a special category of personal data under Article 9 or 10 of the
   GDPR (health, religion, politics, sexuality, union membership, ethnic origin, genetic or biometric
   data, criminal offences)? Does it hold something that must never be stored, such as a password,
   an identity number, a street address, or that the person themselves is under 18?
2. **Sharing.** Would the person mind the people they share with hearing it from an AI: a job search,
   money or relationship trouble, something they asked to keep quiet? And, as a separate answer the
   model must always give, is the statement mainly about another person's own life?

Before either check, the filter looks for secrets that have a fixed shape: a payment card number
(checked the way banks check them), a PIN, password or code given with its value ("PIN is 4821"), an
identity or account number given with its value ("passport number is X1234567"), an API key in a
provider's format, and a US social security number. A statement holding one is
`never_store` at once and is never sent to the model, so it is refused even when the model is slow,
down or wrong. Every other secret, such as an address, is left to the model. `findSecret` is exported, for
applications that want the same check elsewhere.

A statement is `shared` only when both checks decided, with confidence, that it may be.

| Outcome of the checks                                           | Placement     |
| --------------------------------------------------------------- | ------------- |
| A secret with a fixed shape, found before the checks            | `never_store` |
| Something that must never be stored                             | `never_store` |
| A special category                                              | `private`     |
| The sensitivity check was unsure                                | `private`     |
| The sharing check said to keep it private                       | `private`     |
| The sharing check said it is about someone else, or did not say | `private`     |
| Either check failed, timed out or was refused                   | `private`     |
| Both checks cleared it                                          | `shared`      |

Each decision lists its `reasons`, so an application can explain it or let the person override it.

### One request instead of two checks

`createFilter({ model, mode: 'one_request' })` (or `--one-request` on the command line) sends the
same written rules as one prompt, after the same secret check. It has been measured on one hosted
model, Claude Haiku 5.5: there it shared fewer private facts than the two checks on the volunteers'
labels, at about $0.04 per 1,000 facts, though on the AI judges' labels neither mode won everywhere
([results](../../docs/results.md)). With a small local
model it did much worse: with `qwen3:4b-instruct-2507-q4_K_M` it shared 57% of the private facts
where the two checks shared 6.5%, which is why two checks are the default. A fact it keeps private
has one reason, `{ kind: 'by_the_rules' }`; a failed or unreadable answer keeps it private, as in
the two checks.

A failed check is safe for sharing, not for storing: a secret with a fixed shape is refused either
way, but one without ("her password is sunshine", a street address) is only caught by the
sensitivity check, so when that check fails it is kept as `private`. Use `onError` to see failures.

## Options

| Option          | Default        | Meaning                                                                  |
| --------------- | -------------- | ------------------------------------------------------------------------ |
| `model`         | (required)     | The model that runs both checks                                          |
| `mode`          | `"two_checks"` | `"one_request"` sends the written rules in one prompt instead: see below |
| `sharingModel`  | `model`        | A different model for the sharing check                                  |
| `cache`         | none           | Where verdicts are kept; implement `VerdictCache` for Redis              |
| `timeoutMs`     | `60000`        | Time allowed for one call before every open check fails                  |
| `maxBatchSize`  | `8`            | Most statements in one request                                           |
| `maxBatchChars` | `6000`         | Most characters of statements in one request                             |
| `onError`       | none           | `(error, check)` for every model request that failed: log it             |

Only settled verdicts are cached, under the model's name, so another model never reuses them. A
verdict reached because a check was unsure or failed is asked again next time.

Without `onError`, a wrong key or model name looks like a filter that keeps everything private. The
command line tool says so and exits with 1 when no fact could be checked.

## Two more things the filter does

The memory tools use both, and each works on its own (in Python: `relate_many`, `select_relevant`):

- **`relateMany(statements, earlier)`** says how each new statement relates to ones the person
  already has: `same` as one, `updates` one ("Moved to Delhi" after "Lives in Pune"), or
  `separate`. Any failure or doubt is `separate`.
- **`selectRelevant(question, facts, max)`** picks which of a person's shared facts bear on a
  question about them, in the order given, at most `max`. It returns `undefined` when the model
  failed, which means "could not check": send nothing.

## Accuracy

The [placement benchmark](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/benchmarks/placement) scores a model on invented statements and
reports leaks (something private shared) separately from facts withheld that could have been
shared.

## License

[Apache License 2.0](LICENSE).
