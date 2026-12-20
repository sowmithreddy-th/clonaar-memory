import {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_OLLAMA_MODEL,
  DEFAULT_OPENAI_MODEL,
  type ModelChoice,
  modelFromEnvironment,
} from './auto-model.js';
import { createFilter, type PlacementDecision, type PlacementReason } from './filter.js';
import { findSecret } from './secrets.js';

export { DEFAULT_ANTHROPIC_MODEL, DEFAULT_OLLAMA_MODEL, DEFAULT_OPENAI_MODEL };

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
  --one-request       Place facts in one request with the written rules, not two checks.
                      Measured on Claude Haiku 5.5 only, where it did best on people's labels;
                      far less safe with a small local model.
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

type Choice = ModelChoice;

interface Parsed {
  facts: string[];
  choice: Choice;
  json: boolean;
  oneRequest: boolean;
  timeoutSeconds: number;
  help: boolean;
}

/** Reads the command line. Throws an Error with a sentence for the person when it is wrong. */
export function parseArgs(args: readonly string[]): Parsed {
  const parsed: Parsed = {
    facts: [],
    choice: { kind: 'auto' },
    json: false,
    oneRequest: false,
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
    } else if (arg === '--one-request') {
      parsed.oneRequest = true;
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
    case 'by_the_rules':
      return 'private by the written rules';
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

  const chosen = await modelFromEnvironment(parsed.choice, io);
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
      mode: parsed.oneRequest ? 'one_request' : 'two_checks',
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
