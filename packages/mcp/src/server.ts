import type { Filter } from '@clonaar/filter';
import {
  type MemoryStore,
  type MemoryTools,
  memoryTools,
  type ReadyMadeStore,
  type StoreContext,
} from '@clonaar/tools';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { ME } from './home.js';

export const APP_NAME = 'Clonaar Memory';

export interface MemoryServerOptions {
  readonly store: ReadyMadeStore;
  readonly filter: Filter;
  /** The server's version, as clients show it. */
  readonly version: string;
  /** How often to look for people added by `import` from another window, in ms. Default 5,000. */
  readonly checkEveryMs?: number;
}

export interface MemoryServer {
  readonly server: Server;
  /** Re-reads who you can ask about, and tells the client when the tools change. */
  refresh(): Promise<void>;
  /** Stops looking for new people. */
  close(): void;
}

/**
 * The memory tools for one person on their own computer. Alone, it offers the three tools about
 * you; the tools about other people appear once someone shares with you (from `import`, or the
 * demo), and the client is told so with MCP's tools/list_changed.
 */
export async function createMemoryServer(options: MemoryServerOptions): Promise<MemoryServer> {
  const { store, filter } = options;
  const context: StoreContext = { userId: ME };
  const build = (withPeople: boolean): MemoryTools<StoreContext> => {
    const view: MemoryStore<StoreContext> = {
      save: (ctx, facts) => store.save(ctx, facts),
      recall: (ctx, question) => store.recall(ctx, question),
      listMemories: (ctx, placement) => store.listMemories(ctx, placement),
      ...(withPeople
        ? {
            findPeople: (ctx: StoreContext, people: readonly string[]) =>
              store.findPeople(ctx, people),
            listPeople: (ctx: StoreContext) => store.listPeople(ctx),
          }
        : {}),
    };
    return memoryTools({ appName: APP_NAME, store: view, filter });
  };
  const peopleCount = async () => (await store.listPeople(context)).length;

  let withPeople = (await peopleCount()) > 0;
  let tools = build(withPeople);
  const server = new Server(
    { name: 'clonaar-memory', title: APP_NAME, version: options.version },
    { capabilities: { tools: { listChanged: true } }, instructions: tools.instructions },
  );

  const refresh = async () => {
    const now = (await peopleCount()) > 0;
    if (now === withPeople) return;
    withPeople = now;
    tools = build(now);
    await server.sendToolListChanged().catch(() => undefined);
  };

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    await refresh().catch(() => undefined);
    return {
      tools: tools.definitions.map((tool) => ({
        name: tool.name,
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema as unknown as { type: 'object' },
        annotations: tool.readOnly
          ? { readOnlyHint: true, openWorldHint: false }
          : { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      })),
    };
  });
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const result = await tools.call(request.params.name, request.params.arguments ?? {}, context);
    return {
      content: [{ type: 'text', text: JSON.stringify(result.value, null, 2) }],
      structuredContent: result.value,
      ...(result.isError ? { isError: true } : {}),
    };
  });

  const timer = setInterval(() => {
    refresh().catch(() => undefined);
  }, options.checkEveryMs ?? 5_000);
  timer.unref();

  return { server, refresh, close: () => clearInterval(timer) };
}
