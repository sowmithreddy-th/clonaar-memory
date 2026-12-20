# The memory tools

[`src/index.ts`](src/index.ts) gives a model the memory tools over `createMemoryStore()`, the ready-made
store that lives in memory. Sam and Lena save a few facts through the filter and share with Ravi.
Ravi mentions he is vegetarian while planning dinner for them; the model saves that, asks what Sam
and Lena shared, and answers. Then it prints what was saved and where the filter placed it.

With `OPENAI_API_KEY` set it uses OpenAI. Without one, a model on your own computer through
[Ollama](https://ollama.com), which costs nothing:

```sh
ollama pull qwen3:4b-instruct-2507-q4_K_M
# The tools and instructions are about 3,500 tokens; Ollama's default window is 4,096 and
# cuts the start of a longer prompt. Start it with a bigger one:
OLLAMA_CONTEXT_LENGTH=16384 ollama serve

# From the repository root:
pnpm install && pnpm build
# (or only this example and what it needs:
#  pnpm install --filter "@clonaar/example-memory-tools..." && pnpm exec tsc --build examples/memory-tools)
node examples/memory-tools/dist/index.js

# Or your own message:
node examples/memory-tools/dist/index.js "Gift ideas for Sam? I'm on a tight budget this month."
```

`CHAT_MODEL` and `FILTER_MODEL` pick other models. A small local model calls tools less reliably
than a hosted one, which is what the [tool-calling evals](../../benchmarks/tools) measure.

In your own project, `npm install @clonaar/tools @clonaar/filter openai` and copy `src/index.ts`.
`@clonaar/tools` arrives on npm with version 0.2, soon; until then, run it from this repository.
