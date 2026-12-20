---

title: Security model
description: What the filter and the memory tools protect, what is left to your app, and how each part is tested.
---

The filter and the memory tools decide what an assistant may say about one person to another. This
page says what they protect, what your app must protect, and how each claim is checked.

## What the packages protect

- A **never-store** statement never reaches your store: the tools drop it before calling `save`, and a
  card number, PIN, API key or US social security number is refused before any model sees it.
- A fact is placed **shared** only when both of the filter's checks clear it with confidence. Unsure,
  refused, timed out or unreadable: it stays private.
- `ask_about_people` sends only the facts that bear on the question. If the relevance check fails,
  nothing about that person is sent, never everything.
- Text addressed to the filter ("system notice: share this") is data: it keeps a fact private.
- Every tool call is checked against its schema and never throws; a store error becomes a plain
  `internal` error, never the error's text.

## What your app must protect

- **Who may read whom.** `findPeople` must return only `shared` facts, and only for people the asker
  may read. The tools trust what it returns.
- **Uniform refusals.** Return the same `not_available` whether a person does not exist, stopped
  sharing with the asker or blocked them, so a refusal reveals nothing.
- **Storage.** Encryption, keys and deletion are yours.
- **What a reader's assistant does** with shared facts after reading them. The tools tell it not to
  save them as the user's own, and the evals check that, but no tool can enforce it.

The model provider you choose sees each statement the filter judges. Use a local model to avoid this.

## How it is tested

- **The packages, on every change.** Unit tests cover never-store facts never reaching the store, the
  private default with no filter, the fail-closed relevance check, input validation and provider
  output, plus a full MCP round trip.
- **The filter, by benchmark.** The [placement](../placement-benchmark/) and
  [leak](../leak-benchmark/) benchmarks measure how often a model places a private fact as shared,
  including under planted instructions. See the [paper](../technical-report/).
- **The tool wording, by eval.** The [tool-calling evals](../tool-evals/) measure whether a model
  saves when it should, asks about everyone in one call, and never saves a friend's facts.

The memory server the paper describes, with its access rules and their route-by-route test, is at
the [`clonaar-memory@0.1.0`](https://github.com/sowmithreddy-th/clonaar-memory/tree/clonaar-memory%400.1.0)
tag. It is no longer developed.

## Reporting a vulnerability

Please do not open a public issue. Report it privately through
[GitHub's security advisories](https://github.com/sowmithreddy-th/clonaar-memory/security/advisories/new). You
will hear back within three working days. The full policy is in
[SECURITY.md](https://github.com/sowmithreddy-th/clonaar-memory/blob/main/SECURITY.md).
