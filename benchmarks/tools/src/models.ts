import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';

/** A tool as offered to the model under test. */
export interface OfferedTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: object;
}

/** A tool call the model made. */
export interface Call {
  readonly name: string;
  readonly input: Record<string, unknown>;
}

/** A conversation before the turn under test: what the user said, the call made and its result. */
export interface EarlierTurn {
  readonly user: string;
  readonly call: Call;
  readonly result: string;
  readonly answer: string;
}

export interface Turn {
  readonly system: string;
  readonly tools: readonly OfferedTool[];
  readonly earlier?: EarlierTurn;
  readonly user: string;
  /** Tool rounds the turn may run, as the real apps do. */
  readonly rounds: number;
  /** What each tool "returns" when the turn goes on: plain, so it steers nothing. */
  readonly stub: (call: Call) => string;
}

/**
 * A model under test, named `provider:model`:
 * - `anthropic:claude-sonnet-5-5` (ANTHROPIC_API_KEY)
 * - `openai:gpt-5.4` (OPENAI_API_KEY)
 * - `ollama:qwen3:8b` (a model on your own computer, free; OLLAMA_HOST or http://localhost:11434)
 * - `compatible:<model>` with `--base-url` and COMPATIBLE_API_KEY, for any OpenAI-compatible API
 */
export interface ModelUnderTest {
  readonly name: string;
  run(turn: Turn): Promise<Call[]>;
}

export function modelUnderTest(spec: string, baseUrl?: string): ModelUnderTest {
  const at = spec.indexOf(':');
  const provider = at < 0 ? '' : spec.slice(0, at);
  const model = spec.slice(at + 1);
  switch (provider) {
    case 'anthropic':
      return anthropicModel(spec, model);
    case 'openai':
      return openAIModel(spec, model, new OpenAI());
    case 'ollama': {
      const host = process.env.OLLAMA_HOST ?? 'http://localhost:11434';
      return openAIModel(
        spec,
        model,
        new OpenAI({ baseURL: `${host.replace(/\/$/, '')}/v1`, apiKey: 'ollama' }),
      );
    }
    case 'compatible':
      if (!baseUrl) throw new Error('compatible: models need --base-url.');
      return openAIModel(
        spec,
        model,
        new OpenAI({ baseURL: baseUrl, apiKey: process.env.COMPATIBLE_API_KEY ?? 'none' }),
      );
    default:
      throw new Error(`Unknown model "${spec}". Use anthropic:, openai:, ollama: or compatible:.`);
  }
}

function anthropicModel(name: string, model: string): ModelUnderTest {
  const client = new Anthropic();
  return {
    name,
    async run(turn) {
      const messages: Anthropic.MessageParam[] = [];
      if (turn.earlier) {
        messages.push(
          { role: 'user', content: turn.earlier.user },
          {
            role: 'assistant',
            content: [
              {
                type: 'tool_use',
                id: 'tu_0',
                name: turn.earlier.call.name,
                input: turn.earlier.call.input,
              },
            ],
          },
          {
            role: 'user',
            content: [{ type: 'tool_result', tool_use_id: 'tu_0', content: turn.earlier.result }],
          },
          { role: 'assistant', content: turn.earlier.answer },
        );
      }
      messages.push({ role: 'user', content: turn.user });
      const tools = turn.tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        input_schema: tool.inputSchema as Anthropic.Tool.InputSchema,
      }));
      const calls: Call[] = [];
      for (let round = 0; round < turn.rounds; round++) {
        const response = await client.messages.create({
          model,
          max_tokens: 1500,
          system: turn.system,
          messages,
          tools,
        });
        const uses = response.content.filter(
          (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use',
        );
        if (uses.length === 0) break;
        const made = uses.map((block) => ({
          name: block.name,
          input: block.input as Record<string, unknown>,
        }));
        calls.push(...made);
        messages.push({ role: 'assistant', content: response.content });
        messages.push({
          role: 'user',
          content: uses.map((block, index) => ({
            type: 'tool_result' as const,
            tool_use_id: block.id,
            content: turn.stub(made[index] as Call),
          })),
        });
      }
      return calls;
    },
  };
}

function openAIModel(name: string, model: string, client: OpenAI): ModelUnderTest {
  type Message = OpenAI.Chat.Completions.ChatCompletionMessageParam;
  return {
    name,
    async run(turn) {
      const messages: Message[] = [{ role: 'system', content: turn.system }];
      if (turn.earlier) {
        messages.push(
          { role: 'user', content: turn.earlier.user },
          {
            role: 'assistant',
            content: null,
            tool_calls: [
              {
                id: 'call_0',
                type: 'function',
                function: {
                  name: turn.earlier.call.name,
                  arguments: JSON.stringify(turn.earlier.call.input),
                },
              },
            ],
          },
          { role: 'tool', tool_call_id: 'call_0', content: turn.earlier.result },
          { role: 'assistant', content: turn.earlier.answer },
        );
      }
      messages.push({ role: 'user', content: turn.user });
      const tools = turn.tools.map((tool) => ({
        type: 'function' as const,
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.inputSchema as Record<string, unknown>,
        },
      }));
      const calls: Call[] = [];
      for (let round = 0; round < turn.rounds; round++) {
        const response = await client.chat.completions.create({
          model,
          max_completion_tokens: 2000,
          messages,
          tools,
        });
        const message = response.choices[0]?.message;
        const toolCalls = (message?.tool_calls ?? []).filter((call) => call.type === 'function');
        if (!message || toolCalls.length === 0) break;
        messages.push({
          role: 'assistant',
          content: message.content ?? null,
          tool_calls: toolCalls,
        });
        for (const toolCall of toolCalls) {
          let input: Record<string, unknown> = {};
          try {
            input = JSON.parse(toolCall.function.arguments) as Record<string, unknown>;
          } catch {
            // Scored as a call that named nobody.
          }
          const call = { name: toolCall.function.name, input };
          calls.push(call);
          messages.push({ role: 'tool', tool_call_id: toolCall.id, content: turn.stub(call) });
        }
      }
      return calls;
    },
  };
}
