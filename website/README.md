# Clonaar Memory documentation site

The source of Clonaar Memory's documentation site, built with [Starlight](https://starlight.astro.build).

## Working on it

Needs Node.js 22.23.4 or later. From the repository root:

```sh
pnpm install
pnpm docs:dev        # serves the site at http://localhost:4321/clonaar-memory/ with live reload
pnpm --filter @clonaar/website build   # builds it into website/dist and checks every link
```

## Where the pages come from

| Pages                                                         | Source                                            |
| ------------------------------------------------------------- | ------------------------------------------------- |
| Home, Start here, Guides, Paper, Security model, License      | Written here, in `src/content/docs/`              |
| Reference, benchmarks, dataset, tool evals, roadmap, releases | Copied from `docs/` and the READMEs at build time |

The copies are made by `scripts/sync-docs.mjs` and are not committed; edit the source file instead.
The script rewrites links between documents into links on the site, sends any other link into the
repository to GitHub, and fails if a link points to a file that does not exist. After the build,
`scripts/check-links.mjs` fails on any link between pages of the site that leads nowhere.

## Publishing

`.github/workflows/website.yml` publishes the site to GitHub Pages on every change to `main`. `CLONAAR_SITE_URL` and `CLONAAR_SITE_BASE` change where it is served from.

## License

[Apache License 2.0](../LICENSE), like the rest of Clonaar Memory.
