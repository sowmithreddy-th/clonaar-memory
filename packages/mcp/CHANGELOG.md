# @clonaar/mcp

## 0.2.2

### Patch Changes

- 9555bde: The package pages no longer say "Not yet published" or "coming soon": 0.2 is on npm and PyPI, and
  the Python guide installs with `pip install clonaar-memory`.
- Updated dependencies [9555bde]
  - @clonaar/filter@0.2.2
  - @clonaar/tools@0.2.2

## 0.2.1

### Patch Changes

- 85a5a98: Installs again. 0.2.0 was published with `workspace:*` in place of the real versions of
  `@clonaar/filter` and `@clonaar/tools`, so `npm install` and `npx @clonaar/mcp` failed with
  "Unsupported URL Type". Packages are now packed by pnpm, which writes the real versions, and the
  release checks that none is left.
- Updated dependencies [85a5a98]
  - @clonaar/tools@0.2.1
  - @clonaar/filter@0.2.1

## 0.2.0

### Minor Changes

- ed5a0de: New package: a local MCP server, so one private memory works in Claude, Cursor and any MCP app. `claude mcp add clonaar -- npx -y @clonaar/mcp`. Facts live in one SQLite file on your computer (`~/.clonaar/memory.db`), and every save goes through the privacy filter, with OpenAI, Anthropic or a free Ollama model, found by itself; with no model, secrets are still refused and every other fact is kept private. `--demo` fills a separate file with Arun, Sam and Lena, who share with you, so the README's dinner question works in a minute with no key. The tools about other people appear only once someone shares with you, and the app is told when they do. `export` writes only your shared facts to a file for a friend, `import` adds theirs after showing every fact and asking (each fact is checked as a save would be: secrets refused, and with a model only facts it places shared are kept; a newer file replaces the old), `list` shows everything with where it is kept. Also a one-click Claude Desktop bundle, `clonaar-memory.mcpb`, on each release.

### Patch Changes

- Updated dependencies [3c98ce0]
- Updated dependencies [9558549]
- Updated dependencies [65f951d]
- Updated dependencies [8b36b89]
- Updated dependencies [ed5a0de]
- Updated dependencies [d98b793]
- Updated dependencies [4486858]
- Updated dependencies [30cd17a]
- Updated dependencies [fe00610]
- Updated dependencies [9558549]
- Updated dependencies [d47daea]
- Updated dependencies [9558549]
- Updated dependencies [d98b793]
- Updated dependencies [b93c40d]
- Updated dependencies [65f951d]
  - @clonaar/filter@0.2.0
  - @clonaar/tools@0.2.0
