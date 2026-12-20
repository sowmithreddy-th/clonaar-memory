# Notes for coding agents

Guidance for AI coding tools working in this repository. Humans should read
[CONTRIBUTING.md](CONTRIBUTING.md); everything there applies here too.

## Commands

```sh
pnpm install
pnpm build    # tsc --build across all packages
pnpm test     # vitest, all packages
pnpm lint     # biome check, then every changeset
pnpm format   # biome check --write
pnpm benchmark --provider <anthropic|openai> --model <id> [--split held_out] [--dry-run]
pnpm eval:tools --eval <save|ask> --models <provider:model> [--arms shipped,previous] [--estimate]
```

`pnpm benchmark` and `pnpm eval:tools` call a paid model API unless the model is `ollama:`. Do not run
them on a paid model without the maintainer's approval; `--dry-run` / `--estimate` show how many
requests a run would make.

Run `build`, `test` and `lint` before finishing any change.

## Rules

- **Fail closed.** Where fact placement or a relevance check is uncertain, errors or times out, return
  the more private outcome (`stricterPlacement`). Never default to `shared`.
- **Rules are tested both ways.** Every rule needs a test for the allowed case and the refused case.
- **No telemetry or outbound calls** except to the model providers the developer configured. Add no other.
- **No real personal data** in tests, fixtures, examples or benchmarks. Use invented people.
- **Package boundaries.** `filter` depends on nothing in this repository at run time and runs in Node.js
  and the browser. `tools` depends only on `filter` and never calls a model except through it;
  its ready-made stores share `store-rules.ts`, and only `@clonaar/tools/sqlite` loads `node:sqlite`.
  The Python package (`python/`) holds the same filter, tools and stores: `prompts.json` and
  `tools/texts.json` are written from TypeScript, never edited by hand, and both languages replay
  `packages/tools/spec/store-scenario.json`, so a change to a store's behaviour changes that script.
- **Tool wording.** Any change to `packages/tools/src/texts.ts` is judged with `benchmarks/tools`, run
  before and after on the same models. Keep the descriptions descriptive: never "ALWAYS call" or other
  orders to act unasked.
- Imports between files use the `.js` extension (`./person-id.js`); the packages are native ES modules.
- Keep comments short and only where the reason is not obvious from the code.
- **Documentation site.** `website/` copies `docs/*.md` and the package READMEs at build time. Edit those
  sources, never the copies; a page that is only on the site is written in `website/src/content/docs/`.
- A change to a published package needs a changeset (`pnpm changeset`). A change to the Python package is
  recorded against `@clonaar/filter`: the two share a version. Releases are made only by
  `.github/workflows/release.yml`; see `docs/releasing.md`.
- **Filter prompts.** Any change to `packages/filter/src/prompts.ts` bumps `PROMPT_VERSION` and is judged
  on the benchmark's `development` split. The `held_out` split is never used to tune a prompt.
