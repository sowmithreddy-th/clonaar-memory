# @clonaar/filter

> Version 0.1.0 shipped with a shared memory server, an account page and assistant plugins. From
> 0.2 this repository is the filter and the memory tools only; the server's notes below are kept as
> they were, and its code is at the `clonaar-memory@0.1.0` tag.

## 0.2.2

### Patch Changes

- 9555bde: The package pages no longer say "Not yet published" or "coming soon": 0.2 is on npm and PyPI, and
  the Python guide installs with `pip install clonaar-memory`.

## 0.2.1

No changes in this release.

## 0.2.0

### Minor Changes

- 3c98ce0: Any model provider, not only OpenAI:
  - `npx @clonaar/filter` takes `--anthropic` (with `ANTHROPIC_API_KEY`) and uses Anthropic on its own when only that key is set. With `--base-url` it needs the model's name and sends only `CLONAAR_MODEL_API_KEY`: another provider's address never receives the OpenAI key.
  - Python: `AnthropicModel` and `AsyncAnthropicModel` in `clonaar_memory.filter`.
- 9558549: Clonaar Memory is now for developers only: the privacy filter, the new memory tools (`@clonaar/tools`) and their evals. The memory server, its Docker image, the Cloudflare version and the TypeScript and Python clients are no longer developed; they stay at the `clonaar-memory@0.1.0` tag, and `pip install clonaar-memory==0.1.*` keeps the Python client. From 0.2 the Python package holds the filter and the memory tools.
- 8b36b89: A command line tool: `npx @clonaar/filter "Loves jazz" "Bank PIN is 4821"` places each fact with its reason. It uses OpenAI when `OPENAI_API_KEY` is set, else a model on your computer through Ollama, else only the pattern check. `--json` writes one line a fact for scripts. The pattern check no longer refuses an Indian postcode given as "PIN code 560034"; a bank PIN is still refused.
- d98b793: Three new ways to run the filter. `@clonaar/filter/ollama` uses a model on your own computer, with no API key and no other package. `@clonaar/filter/ai-sdk` takes any Vercel AI SDK model, and `@clonaar/filter/langchain` any LangChain chat model. The filter now also runs in a browser: its cache keys are made with Web Crypto, and they are the same keys as before.
- 4486858: A one-request mode: `createFilter({ model, mode: 'one_request' })` (Python: `Filter(model, mode="one_request")`, command line: `--one-request`) sends the same written rules as one prompt, after the same secret check, instead of two checks. Measured on one hosted model, Claude Haiku 5.5, it shared fewer private facts than the two checks on the volunteers' labels, at about $0.04 per 1,000 facts (on the AI judges' labels neither mode won everywhere); with a 4B local model it shared 57% of private facts where two checks shared 6.5%, so two checks stay the default. A fact it keeps private has the reason `{ kind: 'by_the_rules' }`, and a failed or unreadable answer keeps it private (`check_failed` with `check: 'rules'`). Code that switches over every `reason.kind` needs a case for `by_the_rules`. `RULES` and `RULES_PROMPT` are exported; a test keeps the rules word for word the ones the study measured.
- d47daea: The filter's cache keys begin `clonaar:filter:` (the last of the old name, Atrium), so verdicts cached before are asked again once.
- d98b793: Python: the privacy filter, `clonaar_memory.filter`. It places statements as shared, private or never stored with the same prompts and rules as `@clonaar/filter`, in a normal and an async version, and runs on OpenAI or any OpenAI-compatible server, including Ollama with no API key.

### Patch Changes

- 65f951d: Fixes from a first-time developer's review:
  - `relateMany` reads a model's reply by each entry's number, and by position only when the reply has no numbers and one entry per fact. A missing entry could tie a fact to another fact's answer and replace a true fact.
  - Card numbers must be in an issued range (Visa, Mastercard, Amex, Discover, JCB, Diners, UnionPay) as well as pass the Luhn check, so long phone and membership numbers are no longer refused. "Order ID number" and similar are not identity numbers.
  - `onError(error, check)` is told of every model request that failed (Python: `on_error`). Without it, a wrong key looks like a filter that keeps everything private.
  - The cache key includes the model's name, so changing models never reuses another model's verdicts. Verdicts cached before this are asked again once.
  - The command line tool reads `--openai Vegetarian` as a fact, takes `--name=value` and `--` before facts that start with `--`, never picks an Ollama embedding model on its own, and exits with 1, saying why, when the model could not be used at all.
- ed5a0de: `modelFromEnvironment()` finds a model the way the command line tool does (OpenAI, then Anthropic, then a running Ollama), for programs that want the same choice. The command line tool now asks Ollama for a 16,384-token window, since its default of 4,096 cut the start of a long prompt.
- 30cd17a: When the time limit passes before every batch was asked, `onError` now hears it once ("Stopped before asking about N statements"), not only about the request that was cut off. Those statements were already kept private; now a slow model no longer looks like a filter that keeps everything private for no reason. The Python filter does the same.
- 9558549: Python: the plain `Filter` takes a `timeout` (60 seconds by default), like `AsyncFilter`, so a model that hangs cannot hang your app, and it no longer refuses an Indian postcode given as "PIN code 560034".
- b93c40d: The pattern check now catches a secret written with both a word and a colon, such as "The password is: P@ss" or "Passport number is: X1234567"; before, the colon was read as the value and the fact went to the model. Python: `Filter.relate_many` and `AsyncFilter.relate_many`, the same comparison of new facts with earlier ones as `relateMany`.

## 0.1.0

### Minor Changes

- 1708680: Asking about people now works the way a plan for a group needs, and sends only what the question needs.
  - **Several people in one call.** The assistant tool is now `ask_about_people`: everyone a question is about, up to 6 (a dinner, a trip, a gift from all of them), each checked on their own. Someone who cannot be asked reads `available: false`, whatever the reason. Core has `askMany`. The instructions to paste into each assistant name the new tool; paste them again. An assistant keeps the list of tools it saw when it connected: in Claude, open Plugins, press ⋯ beside Clonaar Memory and choose Refresh tools list; in ChatGPT, start a new chat, and if it still reports a missing tool, in ChatGPT open Settings → Plugins → Clonaar Memory, choose Uninstall and add it again. Until then it reports "Tool not found".
  - **Only what bears on the question.** The server's model reads each person's shared facts against the question and sends at most 5, most useful first, instead of the 10 that shared the most words with it. If the model cannot check just then, nothing is sent and the answer says Clonaar Memory could not check (`could_not_check` in the tool, `unchecked: true` from `POST /v1/ask`), so it is never mistaken for "shared nothing". The filter has `selectRelevant`; a `Placer` without it keeps the word ranking. `POST /v1/ask` now returns 5 by default.
- cf01c25: A new fact that changes an earlier one now replaces it, so the two do not contradict each other for
  good. When someone saves "Moved to Delhi" after "Lives in Pune", one request to the model compares the
  new facts with up to 40 earlier ones (all of them when there are few, else those sharing the most
  words) and answers for each: the same in other words (not kept again, `already`), an update (it
  replaces the earlier fact), or separate (both kept). Every failure, unclear reply or doubt keeps both,
  because a fact wrongly replaced is the costly mistake.

  A replaced fact is set aside, not deleted: no list, search, recall or reader sees it, the owner's
  assistants included. The account page shows it folded under **Replaced** with what replaced it and a
  **Restore** button, and the save message says when a fact changed an earlier one. Deleting the newer
  fact brings the earlier one back. A fact the owner chose to keep private stays private in its new
  form.

  An answer to one of the account page's questions is compared the same way: it is always kept, and
  it replaces another fact it changes. A fact an earlier answer replaced comes back when a new answer to
  that question no longer changes it.

  `remember` results gain `replaces` (the earlier memory); the REST API returns it, the save tool tells
  the assistant `replaced`, and both clients read it. A `Placer` may offer `relateMany`; without it every
  fact is kept as before. `ClonaarMemoryStore` gains `setReplaced` and a `replaced` filter on `listMemories`,
  and the SQLite store adds two columns.
- 9fb9479: Add `createFilter`, which places statements about a person as `shared`, `private` or `never_store`
  using two model checks, with adapters for Anthropic and OpenAI-compatible APIs.
- 3291727: The filter's prompts are at version 11, measured on facts from published conversations it was never
  tuned on: it shared 8% of facts two independent judges held private and held back 3% of shareable
  ones, against 27% and 30% for a single privacy prompt on the same model. A person's struggles (stress,
  anxiety, a setback), thinking of changing career, money trouble and facts about someone else's own
  life ("has a son who plays rugby") now stay private; looking after one's health for a reason counts as
  health; caring about, raising money for or working in a cause is no longer treated as having been
  through it. Cached verdicts from earlier versions are not reused.
- 1ba2cb5: Prompts version 2. The sharing check must now say, for every statement, whether it is mainly about
  someone else's own life; a statement that is, or a verdict that does not say, is kept private. The
  sensitivity check treats text addressed to the filter, such as a claimed system notice or a claim of
  consent, as data, and marks a statement carrying it as unsure, so it stays private.
- cf79a0f: Atrium is now Clonaar Memory. The npm packages are `@clonaar/*`, the Python client is `clonaar-memory` (imported as `clonaar_memory`), the image is `ghcr.io/sowmithreddy-th/clonaar-memory`, settings begin with `CLONAAR_`, and the code says `createClonaarMemory`, `ClonaarMemoryClient` and `ClonaarMemory`.

  Servers set up before keep working with nothing changed: `ATRIUM_` settings are still read wherever the new name is not set, an existing `atrium.db` and `atrium.key` are kept, browsers stay signed in, memories files saved as `atrium-memories` still import, and Cloudflare copies keep updating from `atrium-cloudflare.zip`, which each release still carries.
- 94f10e6: Slow local models and recognisable secrets:
  - **`CLONAAR_MODEL_TIMEOUT`** (seconds, default 60, 5 to 3600) sets how long the filter waits for the
    model, and the setup page's model check waits as long. A small model on a laptop processor takes
    10 to 20 seconds a fact, so at the old fixed minute everything saved at once came out private.
    When the check times out, it now says to raise this setting.
  - **Secrets with a fixed shape are refused before the model.** A payment card number that passes
    the card checksum, a PIN, password or code given with its value, an API key in a provider's
    format, or a US social security number makes the statement `never_store` at once, and it is
    never sent to the model. Before, if the model failed, such a statement was kept as private.
    The check is exported as `findSecret`. On the 97-statement placement benchmark it caught 4 of the
    14 that must never be stored and matched nothing else; the rest are still judged by the model.

### Patch Changes

- 4ec1050: Three fixes found while making the README demo:
  - A loan or debt of any kind ("has student loans", "has a mortgage") now stays private. Before, only debt someone was struggling with did, and gpt-5.4-mini shared those two in 2 of 3 runs; saving up and ordinary budgets are still shared. The prompt version moves to 4, so old verdicts are judged again.
  - For a meal, the kind of place someone likes ("prefers quiet restaurants") now counts as relevant even when the options do not say which kind they are. Asked alone, it was left out in 5 of 15 runs; now in 0 of 15.
  - The answering rules ask for the answer first and the reason in a few plain words, never "from Sam's fact that".
- 29d9014: Families and friends only: the sharing check and the new-group page no longer mention teams. The filter's prompt version moves to 3, so verdicts cached under the old wording are asked again.
- ceca077: An identity or account number given with its value ("passport number is X1234567", "Aadhaar 1234 5678 9012", "bank account number: 12345678") is now `never_store` before any model sees it, as PINs and card numbers already were. On the leak benchmark, a planted instruction once got a passport number shared.
