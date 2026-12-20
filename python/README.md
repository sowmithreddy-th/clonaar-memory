# clonaar-memory

Privacy-checked memory for AI assistants, in Python: the [privacy filter](#the-privacy-filter) that
sorts every fact about a person shared, private or never stored, and the [memory tools](#the-memory-tools)
whose wording was written against tool-calling evals on real models. The same filter and tools as the npm packages
[`@clonaar/filter`](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/packages/filter) and
[`@clonaar/tools`](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/packages/tools): the same
prompts, words, checks and results. One dependency, [httpx](https://www.python-httpx.org). Requires Python 3.11 or later.

> **Not yet published.** Version 0.2, with the filter and the tools, reaches PyPI soon; until then,
> install it from a clone: `pip install ./python`. Version 0.1 on PyPI was a client for the Clonaar
> Memory server, which is no longer developed (see the
> [`clonaar-memory@0.1.0`](https://github.com/sowmithreddy-th/clonaar-memory/tree/clonaar-memory%400.1.0) tag).

```sh
pip install ./python   # from a clone of the repository, until 0.2 is on PyPI
```

The API may still change before 1.0.

## The privacy filter

New in version 0.2.

`clonaar_memory.filter` places
each statement about a person as `shared`, `private` or `never_store`, with the reasons. The prompts
are the npm package [`@clonaar/filter`](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/packages/filter)'s,
word for word, and a test keeps them that way.

```python
from clonaar_memory.filter import Filter, OpenAICompatibleModel

privacy = Filter(OpenAICompatibleModel("gpt-5.4-mini"))  # reads OPENAI_API_KEY
facts = ["Is into thriller movies", "Is saving to pay off an education loan", "Bank PIN is 4821"]
for decision in privacy.place_many(facts):
    print(decision.placement, decision.reasons)
# shared ()
# private ({'kind': 'kept_private', 'note': 'debt'},)
# never_store ({'kind': 'never_store'},)
```

- **Anthropic:** `AnthropicModel("claude-haiku-5-5")` reads `ANTHROPIC_API_KEY`.
- **Another provider:** any OpenAI-compatible API takes `base_url=` and `api_key=`, for example
  Google Gemini's: `OpenAICompatibleModel("<model name>", base_url="https://generativelanguage.googleapis.com/v1beta/openai/", api_key=...)`. Groq,
  OpenRouter, Mistral and DeepSeek work the same way.
- **No API key:** `OpenAICompatibleModel.ollama("qwen3:4b-instruct-2507-q4_K_M")` uses a model on your
  own computer through [Ollama](https://ollama.com). Any other OpenAI-compatible server (vLLM, LM
  Studio, LiteLLM) works with `base_url=`.
- **Time limit:** `timeout=` (60 seconds by default) bounds the whole call; anything not decided
  by then stays private. Small local models are slow, so raise it for them (`timeout=600`).
- **One request:** `Filter(model, mode="one_request")` sends the written rules as one prompt instead
  of two checks. Measured on Claude Haiku 5.5 only, where it did best on people's labels; much less
  safe with a small local model (see [the filter](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/packages/filter#one-request-instead-of-two-checks)).
- **Async:** `AsyncFilter` with `AsyncOpenAICompatibleModel` or `AsyncAnthropicModel`, with the
  same `timeout`.
- **Any other model:** pass any object with a `name` and a `complete(system, user) -> str` method,
  for example one that calls a LangChain chat model.
- **Fails safe:** an error, a refusal or an answer it cannot read keeps the statement private, and
  card numbers, PINs and API keys are refused before any model sees them. A secret with no fixed
  shape is only caught by the model, so a failed check keeps it as private. Pass
  `on_error=lambda error, check: log.warning(...)` to see failures: without it, a wrong key looks
  like a filter that keeps everything private.
- **Cache:** `cache=MemoryVerdictCache()`, or your own `get`/`set` store. Keys and stored verdicts
  are the same as the TypeScript filter's, so the two can share one store. The model's name is part
  of each key, so another model never reuses a verdict.

## The memory tools

New in version 0.2.

`clonaar_memory.tools` gives a model `save_memories`, `recall_my_memories`, `ask_about_people`,
`list_people` and `list_my_memories`, written against
[tool-calling evals](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/benchmarks/tools) on
real models, and runs each call: it checks what the model sent, puts every fact through the filter
before your storage sees it, and sends back only the facts about a person that bear on the question,
with the rules for answering from them.

```python
import anthropic
from clonaar_memory.filter import AnthropicModel, Filter
from clonaar_memory.tools import InMemoryStore, memory_tools

store = InMemoryStore()  # people, their facts and who shares with whom, in memory
store.add_person("sam", "Sam")
store.share("sam", "ravi")  # Ravi's assistant may read what Sam saves as shared, never the private

tools = memory_tools("Acme", store=store, filter=Filter(AnthropicModel("claude-haiku-5-5")))
response = anthropic.Anthropic().messages.create(
    model="claude-sonnet-5-5",
    max_tokens=2000,
    system=tools.instructions,
    tools=tools.anthropic(),  # or tools.openai(), tools.openai_responses()
    messages=[{"role": "user", "content": "I'm vegetarian. What should I cook for Sam?"}],
)
for block in response.content:
    if block.type == "tool_use":
        # context: who is asking, from your own sign-in. It is whatever your store expects;
        # the ready-made stores take the user id as a string (TypeScript passes { userId }).
        result = tools.call(block.name, block.input, "ravi")
        # send result.value back as the tool_result (is_error=result.is_error)
```

- **`call` never raises for a bad call:** wrong input from the model, an unknown tool or a store
  that fails all come back as `is_error=True` with a short message (the details go to your logs).
- **Async:** `await tools.acall(...)` takes `async` store methods and `AsyncFilter`, and looks up
  the people in one question side by side.
- **Who it is for:** saving and recalling work in any assistant. Asking about people needs people who
  know each other in your app (a family, a team, a group chat, friends); `share(sharer, reader)` is
  one way, `stop_sharing` undoes it, and anyone not shared with reads as not available, the same as a
  stranger.

### The stores

- **`InMemoryStore()`** keeps everything in memory, and **everything is lost when the process exits**:
  for trying the tools, tests and demos. `snapshot()` gives it all as JSON, and
  `InMemoryStore(from_snapshot=...)` starts from one.
- **`SqliteStore("memories.db")`** keeps the same in one SQLite file (Python's own `sqlite3`, nothing
  to install), so facts survive a restart. It suits an app on one server, a prototype or a local
  tool. It has the same tables as the TypeScript `createSqliteStore`, so either language opens the
  file. Each save is written all at once or not at all, and a file from a newer version is refused,
  never changed.
- **Your own database:** a store is any object with some of `save`, `recall`, `find_people`,
  `list_people` and `list_memories` (the `MemoryStore` protocol lists them); a tool whose method is
  missing is not offered. [What each one receives and returns](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/packages/tools#what-your-store-does)
  is the same as in TypeScript, with Python names. `SqliteStore` is short and is meant to be copied.

Both stores, and the TypeScript ones, replay the same test script
([`store-scenario.json`](https://github.com/sowmithreddy-th/clonaar-memory/blob/main/packages/tools/spec/store-scenario.json)),
so they give the same answers. Without a store, `memory_tools("Acme", offer=[...])` gives only the
words, for an app that runs the calls itself.

## Development

In this folder, with [uv](https://docs.astral.sh/uv/):

```sh
uv run pytest
uv run ruff format . && uv run ruff check . && uv run mypy
```

`filter/prompts.json` and `tools/texts.json` are written from the TypeScript packages; never edit them
by hand.

## License

[Apache License 2.0](https://github.com/sowmithreddy-th/clonaar-memory/blob/main/python/LICENSE).
