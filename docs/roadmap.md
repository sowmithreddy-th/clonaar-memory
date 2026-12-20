# Roadmap

Clonaar Memory is built in milestones. Each one ends with its checks passing and its documentation written.

| Milestone                   | Scope                                                                                          | Status |
| --------------------------- | ---------------------------------------------------------------------------------------------- | ------ |
| M0 — Foundation             | Workspace, tooling, continuous integration, project policies                                   | Done   |
| M1 — Filter                 | Fact placement with OpenAI, Anthropic or a local model; a public benchmark of synthetic people | Done   |
| M2 — Core and server        | Memories, sharing, blocking, asking about a person, storage                                    | Done   |
| M3 — Connectors             | MCP server, TypeScript and Python clients, members' web page, Docker setup, examples           | Done   |
| M4 — Evaluation and release | Cross-person leak evaluation, technical report, documentation site, first release              | Done   |

From version 0.2 this repository is for developers only: the filter, the memory tools and their
evals. The server from M2 and M3 stays at the `clonaar-memory@0.1.0` tag and is no longer developed.

## Next

| Milestone                 | Scope                                                                                                                                                                                                               | Status        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| M5 — Filter anywhere      | Ollama, Vercel AI SDK and LangChain models; the filter in Python and in the browser; a no-key example                                                                                                               | Built, in 0.2 |
| M6 — Try it in seconds    | A command line tool (`npx @clonaar/filter "…"`)                                                                                                                                                                     | Built, in 0.2 |
| M6b — Memory tools        | `@clonaar/tools`: the tool wording tested with real models, for every provider and MCP, with its evals; ready-made stores in memory and SQLite; the same in Python                                                  | Built, in 0.2 |
| M7 — Integrations         | Ready-made ways to put the filter in front of Mem0 and LangGraph memory                                                                                                                                             | Next          |
| M7b — One request         | A cheaper mode that runs the same written rules as one prompt: measured on Claude Haiku 5.5 only, where it did best on people's labels at about $0.04 per 1,000 facts; two checks stay the default for small models | Built, in 0.2 |
| M9 — A bigger human study | 1,000 facts, each rated by five or more people, so the headline numbers rest on people rather than AI judges; and a decision on exact amounts spent                                                                 | Next          |
| M8 — Stronger floor       | More fixed-shape secrets (recovery phrases, more countries' ID numbers), a strictness setting and your own rules                                                                                                    | Next          |

Have a need that is not here? [Open an issue](https://github.com/sowmithreddy-th/clonaar-memory/issues/new/choose).
