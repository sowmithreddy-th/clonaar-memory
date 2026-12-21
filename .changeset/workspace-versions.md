---
'@clonaar/tools': patch
'@clonaar/mcp': patch
---

Installs again. 0.2.0 was published with `workspace:*` in place of the real versions of
`@clonaar/filter` and `@clonaar/tools`, so `npm install` and `npx @clonaar/mcp` failed with
"Unsupported URL Type". Packages are now packed by pnpm, which writes the real versions, and the
release checks that none is left.
