# @clonaar/tools

## 0.2.2

### Patch Changes

- 9555bde: The package pages no longer say "Not yet published" or "coming soon": 0.2 is on npm and PyPI, and
  the Python guide installs with `pip install clonaar-memory`.
- Updated dependencies [9555bde]
  - @clonaar/filter@0.2.2

## 0.2.1

### Patch Changes

- 85a5a98: Installs again. 0.2.0 was published with `workspace:*` in place of the real versions of
  `@clonaar/filter` and `@clonaar/tools`, so `npm install` and `npx @clonaar/mcp` failed with
  "Unsupported URL Type". Packages are now packed by pnpm, which writes the real versions, and the
  release checks that none is left.
- @clonaar/filter@0.2.1

## 0.2.0

### Minor Changes

- fe00610: `listMemories` takes its placement as optional: `store.listMemories({ userId })` lists everything. In Python, `list_memories(user)` does the same.
- 9558549: New package: memory tools for AI assistants over your own storage. `save_memories`, `recall_my_memories`, `ask_about_people`, `list_people` and `list_my_memories`, with descriptions written against tool-calling evals on real models (`benchmarks/tools`), every save placed by `@clonaar/filter` first, and answers about people that carry only the facts that bear on the question, with rules for answering from them. `createMemoryStore()` is a ready-made store in memory, with `share(from, to)` for who may ask about whom, to try the tools with no database, and `createSqliteStore()` from `@clonaar/tools/sqlite` keeps the same in one SQLite file (built into Node, nothing to install). Ready for Anthropic, OpenAI (Chat Completions and Responses), the Vercel AI SDK and MCP. A saved fact that changes an earlier one ("Moved to Denver" after "Lives in Chicago") replaces it, and a repeat is not saved twice, when the tools have a filter and the store has `listMemories`. Python: the same tools and stores in `clonaar_memory.tools`.

### Patch Changes

- 65f951d: Fixes from a first-time developer's review:
  - A fact that a later one replaces is kept, out of every read, with `replacedBy` in `snapshot()`, as the docs said; `forget` deletes it too. The SQLite store's file moves to schema version 2 by itself when opened.
  - A fact said again in other words is saved once and reports where it is kept (`{ status: 'already', placement }`). If it now reads as private, it becomes private: a stricter verdict is never lost.
  - `maxPeople` and `maxFacts` must be positive whole numbers (Python: `max_people`, `max_facts`).
  - `aiSdkTools` throws on a failed call, so the Vercel AI SDK hands the model a tool error instead of a normal result.
  - Needs Node.js 22.13 or later (for `node:sqlite`).
- Updated dependencies [3c98ce0]
- Updated dependencies [9558549]
- Updated dependencies [65f951d]
- Updated dependencies [8b36b89]
- Updated dependencies [ed5a0de]
- Updated dependencies [d98b793]
- Updated dependencies [4486858]
- Updated dependencies [30cd17a]
- Updated dependencies [d47daea]
- Updated dependencies [9558549]
- Updated dependencies [d98b793]
- Updated dependencies [b93c40d]
  - @clonaar/filter@0.2.0
