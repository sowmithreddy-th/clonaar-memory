---
'@clonaar/mcp': minor
---

New package: a local MCP server, so one private memory works in Claude, Cursor and any MCP app. `claude mcp add clonaar -- npx -y @clonaar/mcp`. Facts live in one SQLite file on your computer (`~/.clonaar/memory.db`), and every save goes through the privacy filter, with OpenAI, Anthropic or a free Ollama model, found by itself; with no model, secrets are still refused and every other fact is kept private. `--demo` fills a separate file with Arun, Sam and Lena, who share with you, so the README's dinner question works in a minute with no key. The tools about other people appear only once someone shares with you, and the app is told when they do. `export` writes only your shared facts to a file for a friend, `import` adds theirs (a newer file replaces the old), `list` shows everything with where it is kept. Also a one-click Claude Desktop bundle, `clonaar-memory.mcpb`, on each release.
