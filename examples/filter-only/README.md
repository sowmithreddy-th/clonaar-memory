# The filter alone

[`src/index.ts`](src/index.ts) places five facts as `shared`, `private` or `never_store` on a model
on your own computer. It needs no API key, and nothing leaves your computer: only
[Ollama](https://ollama.com) and Node.js 22.

```sh
ollama pull qwen3:4b-instruct-2507-q4_K_M

# From the repository root:
pnpm install && pnpm build
node examples/filter-only/dist/index.js

# Or your own facts:
node examples/filter-only/dist/index.js "Plays football on Thursdays" "Was just diagnosed with diabetes"
```

A real run on a laptop processor took under three minutes, most of it loading the model:

```text
  shared      Loves thriller movies
  private     Is paying off a car loan  (money trouble)
  private     Is quietly looking for a new job  (job search)
  private     Is learning the cello  (the sharing check failed, so it stays private)
  never_store Bank PIN is 4821  (must never be stored)
```

The fourth line is the filter failing safe: the small model's answer for that fact could not be read,
so the fact was kept private rather than guessed. A hosted model rarely does this; a slow or small
one sometimes will.

Set `OLLAMA_MODEL` to use another model. Small models are careful: they keep more ordinary facts
private than a hosted model would. To use OpenAI, Anthropic, the Vercel AI SDK or LangChain instead,
change one line; see [the filter's README](../../packages/filter#models).

It uses [`@clonaar/filter`](../../packages/filter).
