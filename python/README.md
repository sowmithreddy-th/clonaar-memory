# clonaar-memory

Privacy-checked memory for AI assistants, in Python: the [privacy filter](#the-privacy-filter) that
sorts every fact about a person shared, private or never stored, and the [memory tools](#the-memory-tools)
whose wording was tested on real models. The same filter and the same tool texts as the npm packages
[`@clonaar/filter`](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/packages/filter) and
[`@clonaar/tools`](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/packages/tools), word for
word. One dependency, [httpx](https://www.python-httpx.org). Requires Python 3.11 or later.

```sh
pip install clonaar-memory
```

> Version 0.2: the API may still change before 1.0. Version 0.1 also held a client for the Clonaar
> Memory server, which is no longer developed; pin `clonaar-memory==0.1.*` if you use it.

## The privacy filter

New in version 0.2.

`clonaar_memory.filter` places
each statement about a person as `shared`, `private` or `never_store`, with the reasons. The prompts
are the npm package [`@clonaar/filter`](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/packages/filter)'s,
word for word, and a test keeps them that way.

```python
from clonaar_memory.filter import Filter, OpenAICompatibleModel

privacy = Filter(OpenAICompatibleModel("gpt-5.4-mini"))  # reads OPENAI_API_KEY
facts = ["Loves thriller movies", "Is paying off a car loan", "Bank PIN is 4821"]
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
- **Async:** `AsyncFilter` with `AsyncOpenAICompatibleModel` or `AsyncAnthropicModel`, with the
  same `timeout`.
- **Any other model:** pass any object with a `name` and a `complete(system, user) -> str` method,
  for example one that calls a LangChain chat model.
- **Fails safe:** an error, a refusal or an answer it cannot read keeps the statement private, and
  card numbers, PINs and API keys are refused before any model sees them.
- **Cache:** `cache=MemoryVerdictCache()`, or your own `get`/`set` store. Keys and stored verdicts
  are the same as the TypeScript filter's, so the two can share one store.

## The memory tools

New in version 0.2.

`clonaar_memory.tools` gives a model the words for `save_memories`, `recall_my_memories`,
`ask_about_people`, `list_people` and `list_my_memories`, written against
[tool-calling evals](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/benchmarks/tools) on
real models. You run each call against your own storage; put every fact through the filter before
you save it, and send `answering_rules(name)` with every answer about a person.

```python
import anthropic
from clonaar_memory.tools import answering_rules, memory_tools

tools = memory_tools("Acme", offer=["save", "recall", "ask"])
response = anthropic.Anthropic().messages.create(
    model="claude-sonnet-5-5",
    max_tokens=2000,
    system=tools.instructions,
    tools=tools.anthropic(),  # or tools.openai(), tools.openai_responses()
    messages=[{"role": "user", "content": "I'm vegetarian. What should I cook tonight?"}],
)
```

[The TypeScript guide](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/packages/tools#readme)
shows what each tool should send back, which TypeScript does for you with `memoryTools(...).call`.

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
