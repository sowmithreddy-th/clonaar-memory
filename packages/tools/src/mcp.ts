import type { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { MemoryTools } from './tools.js';

/**
 * Serves the memory tools from an MCP server, so any MCP client (Claude Desktop, ChatGPT, Cursor,
 * your own agent) can call them. Pass the low-level `Server` from `@modelcontextprotocol/sdk`,
 * created with `tools.instructions` as its instructions, and the context for the user it serves.
 *
 * ```ts
 * import { Server } from '@modelcontextprotocol/sdk/server/index.js';
 * import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
 * import { serveMemoryTools } from '@clonaar/tools/mcp';
 *
 * const server = new Server(
 *   { name: 'acme-memory', version: '1.0.0' },
 *   { capabilities: { tools: {} }, instructions: tools.instructions },
 * );
 * serveMemoryTools(server, tools, { userId: 'me' });
 * await server.connect(new StdioServerTransport());
 * ```
 */
export function serveMemoryTools<Context>(
  server: Server,
  tools: MemoryTools<Context>,
  context: Context | (() => Context | Promise<Context>),
): void {
  server.registerCapabilities({ tools: {} });
  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: tools.definitions.map((tool) => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
      inputSchema: tool.inputSchema as unknown as { type: 'object' },
      annotations: tool.readOnly
        ? { readOnlyHint: true, openWorldHint: false }
        : { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    })),
  }));
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const resolved =
      typeof context === 'function'
        ? await (context as () => Context | Promise<Context>)()
        : context;
    const result = await tools.call(request.params.name, request.params.arguments ?? {}, resolved);
    return {
      content: [{ type: 'text', text: JSON.stringify(result.value, null, 2) }],
      structuredContent: result.value,
      ...(result.isError ? { isError: true } : {}),
    };
  });
}
