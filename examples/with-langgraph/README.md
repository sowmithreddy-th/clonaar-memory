# The filter in front of a LangGraph memory store

If your agent keeps long-term memory in a [LangGraph store](https://langchain-ai.github.io/langgraphjs/concepts/memory/),
put the filter in front of `store.put`. Every fact is placed first: a secret is never stored, a
private fact is saved for the user only, and other people's assistants read only the shared ones.

```ts
import type { Filter } from '@clonaar/filter';
import type { BaseStore } from '@langchain/langgraph';

export async function remember(store: BaseStore, filter: Filter, userId: string, fact: string) {
  const { placement, reasons } = await filter.place(fact);
  if (placement === 'never_store') return { placement, reasons, saved: false }; // a secret: dropped
  await store.put(['memories', userId], crypto.randomUUID(), { text: fact, placement });
  return { placement, reasons, saved: true };
}

// What another person's assistant may read: search with filter: { placement: 'shared' }.
```

The whole example is [`src/remember.ts`](src/remember.ts) and [`src/index.ts`](src/index.ts). This
is an example, not an official LangGraph integration.

## Run it

From a clone of this repository:

```sh
pnpm install && pnpm build
cd examples/with-langgraph
node dist/index.js
```

It needs one of `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or [Ollama](https://ollama.com) running with
`qwen3:4b-instruct-2507-q4_K_M` (free, on your own computer; a first run takes minutes). With a hosted
model it uses the one-request mode; with the local model, the default two checks.

With the local model (a hosted one gives "by the rules" as the reason):

```text
shared      saved    Is into thriller movies
private     saved    Is saving to pay off an education loan (money trouble)
never_store dropped  Bank PIN is 4821 (never store)

What other people's assistants may read about Sam: ["Is into thriller movies"]
```

`src/remember.test.ts` runs the same steps with a stand-in model, with no key, in CI.

## Mem0

Mem0's `add()` takes the conversation and pulls the facts out itself, so there is no single fact to
check before it is saved. To use the filter with Mem0, place each fact yourself and save it with
`infer: false` and its placement in `metadata`, or place each memory `add()` returns and delete the
`never_store` ones (by then the text has already reached Mem0 and its model, so the first way is
safer).
