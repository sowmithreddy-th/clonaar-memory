import { jsonSchema, type Tool, tool } from 'ai';
import type { MemoryTools } from './tools.js';

/**
 * The memory tools for the Vercel AI SDK, bound to one user's context: pass the result as `tools`
 * to `generateText` or `streamText`, and put `tools.instructions` in the system prompt.
 *
 * ```ts
 * import { generateText } from 'ai';
 * import { aiSdkTools } from '@clonaar/tools/ai-sdk';
 *
 * const result = await generateText({
 *   model,
 *   instructions: tools.instructions,
 *   tools: aiSdkTools(tools, { userId }),
 *   prompt: 'Dinner Friday with Sam and Lena. Thai or Italian?',
 * });
 * ```
 */
export function aiSdkTools<Context>(
  tools: MemoryTools<Context>,
  context: Context,
): Record<string, Tool> {
  return Object.fromEntries(
    tools.definitions.map((definition) => [
      definition.name,
      tool({
        description: definition.description,
        inputSchema: jsonSchema(
          definition.inputSchema as unknown as Parameters<typeof jsonSchema>[0],
        ),
        // A thrown error is how the AI SDK tells the model a tool failed (a tool-error part).
        execute: async (input: unknown) => {
          const result = await tools.call(definition.name, input, context);
          if (result.isError) throw new Error(JSON.stringify(result.value));
          return result.value;
        },
      }),
    ]),
  );
}
