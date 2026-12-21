# Releasing

Clonaar Memory is released from GitHub Actions, never from a laptop. Every package carries a record of where
and how it was built: npm provenance and PyPI attestations.

## What is released

| Part                      | Where                            | Version from                                                        |
| ------------------------- | -------------------------------- | ------------------------------------------------------------------- |
| `@clonaar/filter`         | npm                              | `packages/filter/package.json`                                      |
| `@clonaar/tools`          | npm                              | `packages/tools/package.json`                                       |
| `@clonaar/mcp`            | npm                              | `packages/mcp/package.json`                                         |
| `clonaar-memory.mcpb`     | GitHub release of `@clonaar/mcp` | The same as `@clonaar/mcp`                                          |
| MCP registry entry        | registry.modelcontextprotocol.io | `packages/mcp/server.json`, kept in step by `pnpm version-packages` |
| `clonaar-memory` (Python) | PyPI                             | Always the same as `@clonaar/filter`                                |

The memory server, its container image and `@clonaar/client` were released up to version 0.1.0 and
are no longer developed here; their code is at the `clonaar-memory@0.1.0` tag.

## How a release happens

1. **Every change that users would notice carries a changeset** (`pnpm changeset`), naming the packages
   it changes and whether it is a patch, minor or major change. A change to the Python package is
   recorded as a change to `@clonaar/filter`, since the two are released together.
2. **On every push to `main`**, the release workflow keeps a pull request named _Version packages_
   up to date. It applies the changesets: new versions, changelog entries, and the Python package's
   version.
3. **Merging that pull request is the decision to release.** The workflow then finds no changesets
   left, and each publish job checks whether its version is already out:
   - **npm**: builds, tests and checks the packages, then publishes any version not on npm yet.
     Each package is packed by pnpm first, which turns `workspace:*` into real versions; plain
     `npm publish` sends `workspace:*` as it is, and nobody can install the package (0.2.0).
   - **PyPI**: builds the Python package and publishes it.
   - **GitHub releases**: once both succeed, builds the Claude Desktop bundle
     (`scripts/release/build-mcpb.mjs`) and creates a release and tag for each part, with notes
     from its changelog. The `@clonaar/mcp` release carries the bundle and is marked latest, so
     `releases/latest/download/clonaar-memory.mcpb` is always the newest.
4. **The MCP registry**, by hand for now, once npm has the new `@clonaar/mcp`: from `packages/mcp`,
   `mcp-publisher login github` then `mcp-publisher publish`. The registry checks that the npm
   package's `mcpName` matches `server.json`.

A job that fails can be run again from the Actions tab: each one skips whatever is already published.

## Setting it up, once

**GitHub** (done already)

1. Settings → Actions → General → Workflow permissions: **Allow GitHub Actions to create and approve
   pull requests**, so the _Version packages_ pull request can be opened.
2. Optional: a fine-grained token for this repository only, with _Contents_ and _Pull requests_ read
   and write, saved as the secret `RELEASE_TOKEN`, so CI runs on the _Version packages_ pull request.
3. Environments `npm` and `pypi`, with yourself as a required reviewer.

**PyPI** (done already): a trusted publisher for project `clonaar-memory`, workflow `release.yml`,
environment `pypi`.

**npm**: `@clonaar/filter` publishes through a trusted publisher. **`@clonaar/tools` and `@clonaar/mcp`
are new**, and npm can only trust a workflow for a package that already exists, so before their
first release:

4. Create a **granular access token** with read and write access to the `@clonaar` scope, expiring
   in 7 days, and save it as the secret `NPM_TOKEN` in the `npm` environment.
5. After the release, on npm, `@clonaar/tools` and `@clonaar/mcp` each → _Settings → Trusted publishing_: GitHub Actions,
   owner `sowmithreddy-th`, repository `clonaar-memory`, workflow `release.yml`, environment `npm`.
   Then delete the `NPM_TOKEN` secret and the token itself.

## Checking a release before it happens

CI checks on every change what a release would publish:

- `pnpm check:packages` packs each npm package and fails if a file is missing or unwanted, if
  `publint` finds a problem with its fields, or if its types do not resolve
  ([Are the Types Wrong?](https://arethetypeswrong.github.io)).
- The Python job builds the wheel and checks it carries its type information.

To see what the next _Version packages_ pull request will contain, run `pnpm changeset status`.
