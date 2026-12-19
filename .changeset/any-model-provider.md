---
'@clonaar/filter': minor
---

Any model provider, not only OpenAI:

- The playground picks its model from a list of providers (OpenAI, Anthropic, Google Gemini, Groq, OpenRouter, Mistral, DeepSeek, Together AI, another OpenAI-compatible API, or your own computer).
- `npx @clonaar/filter` takes `--anthropic` (with `ANTHROPIC_API_KEY`) and uses Anthropic on its own when only that key is set. With `--base-url` it needs the model's name and sends only `CLONAAR_MODEL_API_KEY`: another provider's address never receives the OpenAI key.
- Python: `AnthropicModel` and `AsyncAnthropicModel` in `clonaar_memory.filter`.
