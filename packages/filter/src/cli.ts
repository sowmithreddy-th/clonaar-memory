import { createFilter, type PlacementDecision, type PlacementReason } from './filter.js';
import { type ClassifierModel, ModelRefusalError } from './model.js';
import { ollamaModel } from './providers/ollama.js';
import { findSecret } from './secrets.js';

/** The small local model the filter was measured with. */
export const DEFAULT_OLLAMA_MODEL = 'qwen3:4b-instruct-2507-q4_K_M';
export const DEFAULT_OPENAI_MODEL = 'gpt-5.4-mini';
/** The Anthropic model on the dataset's leaderboard. */
export const DEFAULT_ANTHROPIC_MODEL = 'claude-haiku-5-5';

const HELP = `Places each fact about a person as shared, private or never stored, with the reason.

Usage:
  npx @clonaar/filter "Is into thriller movies" "Is saving to pay off an education loan" "Bank PIN is 4821"
  cat facts.txt | npx @clonaar/filter          (one fact a line)

The model:
  --ollama [model]    A model on this computer through Ollama: no key, nothing leaves it.
                      (A model name is lowercase, like llama3.1; --ollama=<model> also works.)
                      Default model: ${DEFAULT_OLLAMA_MODEL}
  --openai [model]    OpenAI, with the key in OPENAI_API_KEY. Default model: ${DEFAULT_OPENAI_MODEL}
  --anthropic [model] Anthropic, with the key in ANTHROPIC_API_KEY.
                      Default model: ${DEFAULT_ANTHROPIC_MODEL}
  --base-url <url>    With --openai and a model name: another provider's OpenAI-compatible API,
                      such as Google Gemini, Groq, OpenRouter, Mistral or DeepSeek, or a server of
                      your own. Its key goes in CLONAAR_MODEL_API_KEY (none for a local server).
  --no-model          Only the pattern check for card numbers, PINs and keys.
  With none of these, it uses OpenAI when OPENAI_API_KEY is set, else Anthropic when
  ANTHROPIC_API_KEY is set, else Ollama when it is running, else only the pattern check.

Another provider, for example Google Gemini:
  CLONAAR_MODEL_API_KEY=<your key> npx @clonaar/filter --openai <model name> \
    --base-url https://generativelanguage.googleapis.com/v1beta/openai/ "Is into thriller movies"

Other:
  --                  Everything after it is a fact, even if it starts with --.
  --json              One JSON object a line, for scripts.
  --timeout <sec>     Time allowed for all the facts (default 900; small local models are slow).
  --help              This text.
`;

export interface CliIo {
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string | undefined>>;
  /** The facts piped in, or undefined when nothing is piped. */
  readonly stdin: () => Promise<string | undefined>;
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
  readonly fetch: typeof fetch;
}

type Choice =
  | { kind: 'ollama'; model?: string }
  | { kind: 'openai'; model?: string; baseUrl?: string }
  | { kind: 'anthropic'; model?: string }
  | { kind: 'none' }
  | { kind: 'auto' };

interface Parsed {
  facts: string[];
  choice: Choice;
  json: boolean;
  timeoutSeconds: number;
  help: boolean;
}

/** Reads the command line. Throws an Error with a sentence for the person when it is wrong. */
export function parseArgs(args: readonly string[]): Parsed {
  const parsed: Parsed = {
    facts: [],
    choice: { kind: 'auto' },
    json: false,
    timeoutSeconds: 900,
    help: false,
  };
  let baseUrl: string | undefined;
  const value = (index: number) => {
    const next = args[index + 1];
    return next !== undefined && !next.startsWith('--') ? next : undefined;
  };
  for (let index = 0; index < args.length; index++) {
    const whole = args[index] as string;
    const equals = /^--(?:ollama|openai|anthropic|base-url|timeout)=/.exec(whole);
    const arg = equals ? whole.slice(0, equals[0].length - 1) : whole;
    const given = equals ? whole.slice(equals[0].length) : undefined;
    if (arg === '--') {
      parsed.facts.push(
        ...args.slice(index + 1).flatMap((fact) => (fact.trim() ? [fact.trim()] : [])),
      );
      break;
    }
    if (arg === '--help' || arg === '-h') {
      parsed.help = true;
    } else if (arg === '--json') {
      parsed.json = true;
    } else if (arg === '--no-model') {
      parsed.choice = { kind: 'none' };
    } else if (arg === '--ollama' || arg === '--openai' || arg === '--anthropic') {
      let named = given;
      if (given === undefined) {
        // A model name has no spaces and no capital letters ("llama3.1", "gpt-5.4-mini"); a fact
        // such as "Vegetarian" or "Loves jazz" has one or the other.
        const model = value(index);
        if (model !== undefined && /^[^\sA-Z]+$/.test(model)) {
          named = model;
          index++;
        }
      }
      const kind = arg === '--ollama' ? 'ollama' : arg === '--openai' ? 'openai' : 'anthropic';
      parsed.choice = { kind, ...(named ? { model: named } : {}) };
    } else if (arg === '--base-url') {
      baseUrl = given ?? value(index);
      if (baseUrl === undefined || baseUrl === '') {
        throw new Error('--base-url needs an address, such as http://localhost:1234/v1');
      }
      if (given === undefined) index++;
    } else if (arg === '--timeout') {
      const seconds = Number(given ?? value(index));
      if (!Number.isFinite(seconds) || seconds <= 0) {
        throw new Error('--timeout needs a number of seconds, such as 120');
      }
      parsed.timeoutSeconds = seconds;
      if (given === undefined) index++;
    } else if (arg.startsWith('--')) {
      throw new Error(`Unknown option ${arg}. See --help.`);
    } else if (arg.trim() !== '') {
      parsed.facts.push(arg.trim());
    }
  }
  if (baseUrl !== undefined) {
    if (parsed.choice.kind !== 'openai') {
      throw new Error('--base-url goes with --openai.');
    }
    if (parsed.choice.model === undefined) {
      throw new Error(
        '--base-url needs the model’s name after --openai, as the provider writes it, such as --openai llama3.1',
      );
    }
    parsed.choice = { ...parsed.choice, baseUrl };
  }
  return parsed;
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
async function ollamaModels(io: CliIo, baseUrl: string): Promise<string[] | undefined> {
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

/** The model to use and a line saying which, or undefined for the pattern check alone. */
async function chooseModel(
  choice: Choice,
  io: CliIo,
): Promise<{ model: ClassifierModel; label: string } | { note: string } | { error: string }> {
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
      model: ollamaModel({ model: name, baseUrl: ollamaBase, fetch: io.fetch }),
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

function inWords(reason: PlacementReason): string {
  switch (reason.kind) {
    case 'never_store':
      return 'must never be stored';
    case 'sensitive_category':
      return reason.category.replaceAll('_', ' ');
    case 'kept_private':
      return reason.note ?? 'kept private';
    case 'unsure':
      return 'the model was unsure, so it stays private';
    case 'check_failed':
      return `the ${reason.check} check failed, so it stays private`;
  }
}

function line(fact: string, decision: PlacementDecision | undefined, json: boolean): string {
  if (json) {
    return JSON.stringify(
      decision
        ? { fact, placement: decision.placement, reasons: decision.reasons }
        : { fact, placement: null, reasons: [], note: 'needs a model' },
    );
  }
  if (!decision) {
    return `  ${'?'.padEnd(11)} ${fact}  (needs a model)`;
  }
  const why = [...new Set(decision.reasons.map(inWords))];
  return `  ${decision.placement.padEnd(11)} ${fact}${why.length > 0 ? `  (${why.join(', ')})` : ''}`;
}

/** Runs the command. Returns the exit code. */
export async function run(io: CliIo): Promise<number> {
  let parsed: Parsed;
  try {
    parsed = parseArgs(io.args);
  } catch (error) {
    io.err((error as Error).message);
    return 2;
  }
  if (parsed.help) {
    io.out(HELP);
    return 0;
  }
  if (parsed.facts.length === 0) {
    const piped = await io.stdin();
    parsed.facts = (piped ?? '')
      .split(/\r?\n/)
      .map((fact) => fact.trim())
      .filter((fact) => fact !== '');
  }
  if (parsed.facts.length === 0) {
    io.out(HELP);
    return 2;
  }

  const chosen = await chooseModel(parsed.choice, io);
  if ('error' in chosen) {
    io.err(chosen.error);
    return 1;
  }
  let decisions: (PlacementDecision | undefined)[];
  if ('model' in chosen) {
    if (!parsed.json) {
      io.err(`Placing ${parsed.facts.length} with ${chosen.label}…`);
    }
    let firstError: unknown;
    const filter = createFilter({
      model: chosen.model,
      timeoutMs: parsed.timeoutSeconds * 1000,
      onError: (error) => {
        firstError ??= error;
      },
    });
    decisions = await filter.placeMany(parsed.facts);
    const asked = decisions.filter((decision) => decision?.placement !== 'never_store');
    const allFailed =
      asked.length > 0 &&
      asked.every((decision) => decision?.reasons.some((reason) => reason.kind === 'check_failed'));
    if (allFailed) {
      parsed.facts.forEach((fact, index) => {
        io.out(line(fact, decisions[index], parsed.json));
      });
      const why =
        firstError instanceof Error
          ? firstError.message
          : String(firstError ?? 'no answer in time');
      io.err(`The model could not be used (${why.slice(0, 300)}), so nothing was really checked.`);
      return 1;
    }
  } else {
    if (!parsed.json) {
      io.err(chosen.note);
    }
    decisions = parsed.facts.map((fact) =>
      findSecret(fact) === undefined
        ? undefined
        : { placement: 'never_store', reasons: [{ kind: 'never_store' }] },
    );
  }
  parsed.facts.forEach((fact, index) => {
    io.out(line(fact, decisions[index], parsed.json));
  });
  return 0;
}
