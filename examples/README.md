# Examples

Small programs that use Clonaar Memory. Each runs with no API key, on a model on your own computer.

| Example                            | What it shows                                                     | Needs                       |
| ---------------------------------- | ----------------------------------------------------------------- | --------------------------- |
| [`filter-only`](filter-only)       | The privacy filter alone                                          | Node.js 22, Ollama          |
| [`memory-tools`](memory-tools)     | A model saving, recalling and asking about people over your store | Node.js 22, Ollama          |
| [`with-langgraph`](with-langgraph) | The filter in front of a LangGraph memory store                   | Node.js 22, Ollama or a key |

Inside this repository the examples use the packages next to them (`workspace:*` in
`package.json`). In a project of your own, install them from npm (from version 0.2) and copy the
`src` folder. Every example is licensed under the [Apache License 2.0](filter-only/LICENSE).
