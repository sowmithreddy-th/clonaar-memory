---
'@clonaar/tools': minor
---

New package: memory tools for AI assistants over your own storage. `save_memories`, `recall_my_memories`, `ask_about_people`, `list_people` and `list_my_memories`, with descriptions written against tool-calling evals on real models (`benchmarks/tools`), every save placed by `@clonaar/filter` first, and answers about people that carry only the facts that bear on the question, with rules for answering from them. `createMemoryStore()` is a ready-made store in memory, with `share(from, to)` for who may ask about whom, to try the tools with no database, and `createSqliteStore()` from `@clonaar/tools/sqlite` keeps the same in one SQLite file (built into Node, nothing to install). Ready for Anthropic, OpenAI (Chat Completions and Responses), the Vercel AI SDK and MCP. Python: the same texts, word for word, in `clonaar_memory.tools`.
