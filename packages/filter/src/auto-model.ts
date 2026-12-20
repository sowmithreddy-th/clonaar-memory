import { type ClassifierModel, ModelRefusalError } from './model.js';
import { ollamaModel } from './providers/ollama.js';

/** The small local model the filter was measured with. */
export const DEFAULT_OLLAMA_MODEL = 'qwen3:4b-instruct-2507-q4_K_M';
export const DEFAULT_OPENAI_MODEL = 'gpt-5.4-mini';
/** The Anthropic model on the dataset's leaderboard. */
export const DEFAULT_ANTHROPIC_MODEL = 'claude-haiku-5-5';
/** The window asked of Ollama, in tokens: room for the longest check with its earlier facts. */
const OLLAMA_CONTEXT = 16_384;

/** Which model to use: a named provider, none (the pattern check alone), or the first found. */
export type ModelChoice =
  | { kind: 'ollama'; model?: string }
  | { kind: 'openai'; model?: string; baseUrl?: string }
  | { kind: 'anthropic'; model?: string }
  | { kind: 'none' }
  | { kind: 'auto' };

/** Where keys and addresses come from, and how to call the network. */
export interface ModelEnvironment {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly fetch: typeof fetch;
}

export interface FoundModel {
  readonly model: ClassifierModel;
  /** Names the model for a person, such as "OpenAI gpt-5.4-mini". */
  readonly label: string;
}

/** A model behind any OpenAI-compatible Chat Completions API, called with fetch. */
function openAICompatible(options: {
  model: string;
  baseUrl: string;
  apiKey: string | undefined;
  fetch: typeof fetch;
}): ClassifierModel {
  const name = `openai:${options.model}`;
  return {
    name,
    async complete(request) {
      const response = await options.fetch(
        `${options.baseUrl.replace(/\/+$/, '')}/chat/completions`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(options.apiKey ? { authorization: `Bearer ${options.apiKey}` } : {}),
          },
          body: JSON.stringify({
            model: options.model,
            messages: [
              { role: 'system', content: request.system },
              { role: 'user', content: request.user },
            ],
            response_format: { type: 'json_object' },
          }),
          ...(request.signal ? { signal: request.signal } : {}),
        },
      );
      if (!response.ok) {
        throw new Error(
          `The model answered ${response.status}: ${(await response.text()).slice(0, 200)}`,
        );
      }
      const body = (await response.json()) as {
        choices?: { message?: { content?: string | null; refusal?: string | null } }[];
      };
      const message = body.choices?.[0]?.message;
      if (message?.refusal) {
        throw new ModelRefusalError(name);
      }
      return message?.content ?? '';
    },
  };
}

/** A model behind the Anthropic Messages API, called with fetch. */
function anthropicOverFetch(options: {
  model: string;
  apiKey: string;
  fetch: typeof fetch;
}): ClassifierModel {
  const name = `anthropic:${options.model}`;
  return {
    name,
    async complete(request) {
      const response = await options.fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': options.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: options.model,
          max_tokens: 16_000,
          system: request.system,
          messages: [{ role: 'user', content: request.user }],
        }),
        ...(request.signal ? { signal: request.signal } : {}),
      });
      if (!response.ok) {
        throw new Error(
          `The model answered ${response.status}: ${(await response.text()).slice(0, 200)}`,
        );
      }
      const body = (await response.json()) as {
        stop_reason?: string;
        content?: { type?: string; text?: string }[];
      };
      if (body.stop_reason === 'refusal') {
        throw new ModelRefusalError(name);
      }
      return (body.content ?? [])
        .flatMap((block) => (block.type === 'text' ? [block.text ?? ''] : []))
        .join('');
    },
  };
}

/** Ollama models that turn text into vectors and cannot answer a question. */
const EMBEDDING_MODEL = /embed|minilm|bge-|\bbge\b|e5-|gte-|arctic-embed|rerank/i;

/** The models a running Ollama has, or undefined when none answers. */
async function ollamaModels(io: ModelEnvironment, baseUrl: string): Promise<string[] | undefined> {
  try {
    const response = await io.fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(2_000) });
    if (!response.ok) {
      return undefined;
    }
    const body = (await response.json()) as { models?: { name?: string }[] };
    return (body.models ?? []).flatMap((model) => (model.name ? [model.name] : []));
  } catch {
    return undefined;
  }
}

/**
 * Finds a model the way the command line tool does: the one asked for, or with `{ kind: 'auto' }`
 * OpenAI when OPENAI_API_KEY is set, else Anthropic when ANTHROPIC_API_KEY is set, else a running
 * Ollama. Returns the model and a line naming it, a `note` when none was found (only the pattern
 * check can run), or an `error` sentence when the one asked for cannot be used.
 */
export async function modelFromEnvironment(
  choice: ModelChoice,
  io: ModelEnvironment,
): Promise<FoundModel | { note: string } | { error: string }> {
  const ollamaBase = (io.env.OLLAMA_HOST ?? 'http://localhost:11434').replace(/\/+$/, '');
  const useOpenAI = (model = DEFAULT_OPENAI_MODEL, baseUrl?: string) => {
    // Another provider's address never receives the OpenAI key: only the key meant for it.
    const apiKey = baseUrl ? io.env.CLONAAR_MODEL_API_KEY : io.env.OPENAI_API_KEY;
    if (!baseUrl && !apiKey) {
      return {
        error: 'Set OPENAI_API_KEY to use OpenAI, or try --ollama for a model on this computer.',
      };
    }
    return {
      model: openAICompatible({
        model,
        baseUrl: baseUrl ?? 'https://api.openai.com/v1',
        apiKey,
        fetch: io.fetch,
      }),
      label: baseUrl ? `${model} at ${baseUrl}` : `OpenAI ${model}`,
    };
  };
  const useOllama = async (model?: string) => {
    const models = await ollamaModels(io, ollamaBase);
    if (models === undefined) {
      return {
        error: `Ollama is not running at ${ollamaBase}. Start it, or install it from https://ollama.com.`,
      };
    }
    const chat = models.filter((name) => !EMBEDDING_MODEL.test(name));
    const name = model ?? (chat.includes(DEFAULT_OLLAMA_MODEL) ? DEFAULT_OLLAMA_MODEL : chat[0]);
    if (name === undefined) {
      return { error: `Ollama has no models yet. Run: ollama pull ${DEFAULT_OLLAMA_MODEL}` };
    }
    return {
      // Ollama's default window (4,096 tokens) cuts the start of a long prompt; ask for more.
      model: ollamaModel({
        model: name,
        baseUrl: ollamaBase,
        fetch: io.fetch,
        options: { num_ctx: OLLAMA_CONTEXT },
      }),
      label: `${name} on this computer (Ollama)`,
    };
  };
  const useAnthropic = (model = DEFAULT_ANTHROPIC_MODEL) => {
    const apiKey = io.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return {
        error:
          'Set ANTHROPIC_API_KEY to use Anthropic, or try --ollama for a model on this computer.',
      };
    }
    return {
      model: anthropicOverFetch({ model, apiKey, fetch: io.fetch }),
      label: `Anthropic ${model}`,
    };
  };
  switch (choice.kind) {
    case 'none':
      return { note: 'Only the pattern check ran (--no-model).' };
    case 'openai':
      return useOpenAI(choice.model, choice.baseUrl);
    case 'anthropic':
      return useAnthropic(choice.model);
    case 'ollama':
      return useOllama(choice.model);
    case 'auto': {
      if (io.env.OPENAI_API_KEY) {
        return useOpenAI();
      }
      if (io.env.ANTHROPIC_API_KEY) {
        return useAnthropic();
      }
      const local = await useOllama();
      if ('model' in local) {
        return local;
      }
      return {
        note: 'No model found, so only the pattern check ran. For the rest, set OPENAI_API_KEY or ANTHROPIC_API_KEY, or run Ollama (https://ollama.com).',
      };
    }
  }
}
