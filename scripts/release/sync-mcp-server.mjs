// The MCP registry reads packages/mcp/server.json, which names the npm version to install, so it
// carries the version of @clonaar/mcp. Run by `pnpm version-packages` after Changesets has set it.

import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = path.join(root, 'packages/mcp');
const { version } = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
const file = path.join(dir, 'server.json');
const server = JSON.parse(readFileSync(file, 'utf8'));
server.version = version;
for (const pkg of server.packages) pkg.version = version;
writeFileSync(`${file}.new`, `${JSON.stringify(server, null, 2)}\n`);
renameSync(`${file}.new`, file);
console.log(`server.json now names @clonaar/mcp ${version}.`);
