---
'@clonaar/filter': patch
---

`modelFromEnvironment()` finds a model the way the command line tool does (OpenAI, then Anthropic, then a running Ollama), for programs that want the same choice. The command line tool now asks Ollama for a 16,384-token window, since its default of 4,096 cut the start of a long prompt.
