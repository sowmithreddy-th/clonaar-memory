# Contributing to Clonaar Memory

Thank you for your interest in Clonaar Memory. This guide covers how to set up the project and what a pull
request needs before it can be merged.

## Before you start

- For anything larger than a small fix, open an issue first so the approach can be agreed before you
  spend time on it.
- Security problems must not be reported in public issues. See [SECURITY.md](SECURITY.md).
- All participants are expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Sign your commits

Every commit carries a sign-off, the [Developer Certificate of Origin](DCO.md): a line saying you wrote
the change, or have the right to submit it, under the project's license. `git commit -s` adds it:

```text
Signed-off-by: Your Name <you@example.com>
```

You keep the copyright to your contribution, and it is licensed under Apache-2.0, like the rest.

## Setup

Requires Node.js 22 or later. The repository pins its pnpm version, so enable Corepack once:

```sh
corepack enable
pnpm install
```

| Command               | What it does                                                   |
| --------------------- | -------------------------------------------------------------- |
| `pnpm build`          | Compiles every package                                         |
| `pnpm test`           | Runs all tests                                                 |
| `pnpm lint`           | Checks formatting, lint rules and every changeset              |
| `pnpm check:packages` | Packs the npm packages and checks them as users will see them  |
| `pnpm format`         | Fixes formatting and safe lint issues                          |
| `pnpm benchmark`      | Scores a model on the placement benchmark (calls a paid API)   |
| `pnpm benchmark:leak` | Tries to make the filter leak (calls a paid API)               |
| `pnpm eval:tools`     | Tool-calling evals of the memory tools (paid unless `ollama:`) |
| `pnpm docs:dev`       | Serves the documentation site with live reload                 |

The Python package in `python/` (the filter and the memory tools) uses [uv](https://docs.astral.sh/uv/):
run `uv run pytest` in `python/`.

For an AI coding assistant, the docs are plain text in
[llms.txt](https://sowmithreddy-th.github.io/clonaar-memory/llms.txt) (every page listed) and
[llms-full.txt](https://sowmithreddy-th.github.io/clonaar-memory/llms-full.txt) (all of them).

## Repository layout

| Path              | Contents                                                        |
| ----------------- | --------------------------------------------------------------- |
| `packages/filter` | The privacy filter, `@clonaar/filter`                           |
| `packages/tools`  | The memory tools, `@clonaar/tools`                              |
| `python/`         | The same filter and memory tools in Python; see its README      |
| `benchmarks/`     | Measurements of the filter, and the tool-calling evals          |
| `dataset/`        | The Memory Sharing Benchmark published on Hugging Face          |
| `examples/`       | Small programs that use the packages                            |
| `docs/`           | The paper, the roadmap and how releases are made                |
| `website/`        | The documentation site; see its README                          |
| `scripts/`        | Repository checks run by `pnpm lint`, release and usage scripts |
| `.github/`        | Continuous integration and issue and pull request templates     |

The memory server of version 0.1 is no longer developed here; it is at the `clonaar-memory@0.1.0` tag.

## Pull requests

- Keep each pull request to one change. Small pull requests are reviewed faster.
- Add or update tests. Changes to fact placement or to what a tool returns must include tests for both
  the allowed and the refused case. A change to a tool's wording is run through `pnpm eval:tools`
  before and after, and the pull request says on which models.
- Run `pnpm build`, `pnpm test` and `pnpm lint` before pushing.
- If the change affects a published package, add a changeset with `pnpm changeset` describing it for the
  changelog. Record any change to the Python package against `@clonaar/filter`; they share a
  version. A change to the filter's prompts is made in `@clonaar/filter` and copied to
  Python with `node packages/filter/scripts/write-python-prompts.mjs` (after a build), and a change
  to the tool texts with `node packages/tools/scripts/write-python-texts.mjs`; tests check both.
  How releases are made is in [docs/releasing.md](docs/releasing.md).
- Write commit messages in the [Conventional Commits](https://www.conventionalcommits.org) form, for
  example `feat(filter): place card numbers as never_store`.

## Project principles

These are not up for debate in individual pull requests:

1. **Fail closed.** When the filter or a relevance check is unsure or fails, the more private outcome
   wins.
2. **Only what bears on the question.** An answer about a person carries only their shared facts that
   bear on the question, and nothing when that cannot be checked.
3. **No telemetry.** The packages make no network request except to the model provider the developer
   chose. Add no other.
4. **Synthetic data only.** Tests, examples and benchmarks never contain real personal data.

## Licensing of contributions

All contributions are licensed under the Apache License 2.0, the license they are made under (inbound = outbound).
