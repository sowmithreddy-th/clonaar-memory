import { describe, expect, it } from 'vitest';
import { fakeModel } from './__tests__/fake-model.js';
import { type CliIo, DEFAULT_OLLAMA_MODEL, parseArgs, run } from './cli.js';

/** A model server that answers through the shared fake model, as OpenAI and Ollama both would. */
function modelServer(answers: { privateNote?: Record<string, string>; health?: string[] } = {}) {
  const calls: string[] = [];
  const keys: (string | null)[] = [];
  const model = fakeModel({
    sensitivity: (statement) => ({
      categories: answers.health?.includes(statement) ? ['health'] : [],
      confidence: 'high',
    }),
    sharing: (statement) => {
      const note = answers.privateNote?.[statement];
      return note ? { other: false, share: false, reason: note } : { other: false, share: true };
    },
  });
  const fetchStub: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push(url);
    if (url.endsWith('/api/tags')) {
      return Response.json({ models: [{ name: DEFAULT_OLLAMA_MODEL }] });
    }
    const headers = new Headers(init?.headers);
    keys.push(headers.get('x-api-key') ?? headers.get('authorization'));
    const body = JSON.parse(String(init?.body)) as {
      system?: string;
      messages: { content: string }[];
    };
    if (url.endsWith('/v1/messages')) {
      const text = await model.complete({
        system: body.system ?? '',
        user: body.messages[0]?.content ?? '',
      });
      return Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text }] });
    }
    const content = await model.complete({
      system: body.messages[0]?.content ?? '',
      user: body.messages[1]?.content ?? '',
    });
    return url.endsWith('/api/chat')
      ? Response.json({ message: { content } })
      : Response.json({ choices: [{ message: { content } }] });
  };
  return { fetch: fetchStub, calls, keys };
}

function io(
  args: string[],
  options: { env?: Record<string, string>; stdin?: string; fetch?: typeof fetch } = {},
) {
  const out: string[] = [];
  const err: string[] = [];
  const value: CliIo = {
    args,
    env: options.env ?? {},
    stdin: async () => options.stdin,
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    fetch:
      options.fetch ??
      (async () => {
        throw new TypeError('fetch failed');
      }),
  };
  return { io: value, out, err };
}

describe('parseArgs', () => {
  it('takes a model name after --ollama, but not a fact', () => {
    expect(parseArgs(['--ollama', 'llama3.1', 'Loves jazz']).choice).toEqual({
      kind: 'ollama',
      model: 'llama3.1',
    });
    expect(parseArgs(['--ollama', 'Loves jazz'])).toMatchObject({
      choice: { kind: 'ollama' },
      facts: ['Loves jazz'],
    });
  });

  it('reads a one-word fact as a fact, and --name=value or -- when it is unclear', () => {
    expect(parseArgs(['--openai', 'Vegetarian'])).toMatchObject({
      choice: { kind: 'openai' },
      facts: ['Vegetarian'],
    });
    expect(parseArgs(['--ollama=mistral', 'vegan'])).toMatchObject({
      choice: { kind: 'ollama', model: 'mistral' },
      facts: ['vegan'],
    });
    expect(parseArgs(['--json', '--', '--weird fact', 'another'])).toMatchObject({
      json: true,
      facts: ['--weird fact', 'another'],
    });
    expect(parseArgs(['--timeout=30', 'Loves jazz']).timeoutSeconds).toBe(30);
  });

  it('refuses --base-url without --openai, and unknown options', () => {
    expect(() => parseArgs(['--base-url', 'http://x/v1'])).toThrow('--openai');
    expect(() => parseArgs(['--openai', '--base-url', 'http://x/v1'])).toThrow('model’s name');
    expect(() => parseArgs(['--fast'])).toThrow('Unknown option');
  });
});

describe('the command', () => {
  it('places facts with a running Ollama when there is no key, with the reasons', async () => {
    const server = modelServer({
      privateNote: { 'Is interviewing at other companies': 'job search' },
      health: ['Has diabetes'],
    });
    const {
      io: cli,
      out,
      err,
    } = io(
      [
        'Loves thriller movies',
        'Is interviewing at other companies',
        'Has diabetes',
        'Bank PIN is 4821',
      ],
      { fetch: server.fetch },
    );

    expect(await run(cli)).toBe(0);
    expect(err[0]).toContain(`${DEFAULT_OLLAMA_MODEL} on this computer`);
    expect(out).toEqual([
      '  shared      Loves thriller movies',
      '  private     Is interviewing at other companies  (job search)',
      '  private     Has diabetes  (health)',
      '  never_store Bank PIN is 4821  (must never be stored)',
    ]);
    expect(server.calls.some((url) => url.includes('openai.com'))).toBe(false);
  });

  it('uses OpenAI when its key is set, and writes JSON lines for scripts', async () => {
    const server = modelServer();
    const { io: cli, out } = io(['--json', 'Loves jazz'], {
      env: { OPENAI_API_KEY: 'sk-test' },
      fetch: server.fetch,
    });

    expect(await run(cli)).toBe(0);
    expect(server.calls).toEqual([
      'https://api.openai.com/v1/chat/completions',
      'https://api.openai.com/v1/chat/completions',
    ]);
    expect(JSON.parse(out[0] as string)).toEqual({
      fact: 'Loves jazz',
      placement: 'shared',
      reasons: [],
    });
  });

  it('uses Anthropic with --anthropic, or when only its key is set', async () => {
    for (const args of [['--anthropic', 'Loves jazz'], ['Loves jazz']]) {
      const server = modelServer();
      const {
        io: cli,
        out,
        err,
      } = io(args, {
        env: { ANTHROPIC_API_KEY: 'sk-ant-test' },
        fetch: server.fetch,
      });
      expect(await run(cli)).toBe(0);
      expect(err[0]).toContain('Anthropic claude-haiku-5-5');
      expect(new Set(server.calls)).toEqual(new Set(['https://api.anthropic.com/v1/messages']));
      expect(new Set(server.keys)).toEqual(new Set(['sk-ant-test']));
      expect(out).toEqual(['  shared      Loves jazz']);
    }
  });

  it('sends another provider only the key meant for it, never the OpenAI key', async () => {
    const gemini = 'https://generativelanguage.googleapis.com/v1beta/openai/';
    const server = modelServer();
    const { io: cli } = io(['--openai', 'gemini-model', '--base-url', gemini, 'Loves jazz'], {
      env: { OPENAI_API_KEY: 'sk-openai', CLONAAR_MODEL_API_KEY: 'gemini-key' },
      fetch: server.fetch,
    });
    expect(await run(cli)).toBe(0);
    expect(new Set(server.calls)).toEqual(new Set([`${gemini}chat/completions`]));
    expect(new Set(server.keys)).toEqual(new Set(['Bearer gemini-key']));
  });

  it('runs the pattern check alone when no model is found, and says so', async () => {
    const { io: cli, out, err } = io(['Bank PIN is 4821', 'Loves jazz']);

    expect(await run(cli)).toBe(0);
    expect(err[0]).toContain('only the pattern check ran');
    expect(out).toEqual([
      '  never_store Bank PIN is 4821  (must never be stored)',
      '  ?           Loves jazz  (needs a model)',
    ]);
  });

  it('reads one fact a line from a pipe', async () => {
    const { io: cli, out } = io(['--no-model'], { stdin: 'Bank PIN is 4821\n\nLoves jazz\n' });

    expect(await run(cli)).toBe(0);
    expect(out).toHaveLength(2);
  });

  it('fails clearly when the model asked for is not there', async () => {
    const asked = io(['--ollama', 'Loves jazz']);
    expect(await run(asked.io)).toBe(1);
    expect(asked.err[0]).toContain('Ollama is not running');

    const noKey = io(['--openai', 'Loves jazz']);
    expect(await run(noKey.io)).toBe(1);
    expect(noKey.err[0]).toContain('OPENAI_API_KEY');
  });

  it('says why and exits 1 when the model could not be used at all', async () => {
    const refusing: typeof fetch = async () => new Response('invalid api key', { status: 401 });
    const asked = io(['Loves jazz'], { env: { OPENAI_API_KEY: 'k' }, fetch: refusing });
    expect(await run(asked.io)).toBe(1);
    expect(asked.out[0]).toContain('private');
    expect(asked.err.at(-1)).toContain('401');
  });

  it('never picks an Ollama embedding model on its own', async () => {
    const server = modelServer();
    const tags: typeof fetch = async (input, init) =>
      String(input).endsWith('/api/tags')
        ? Response.json({ models: [{ name: 'nomic-embed-text' }, { name: 'llama3.1' }] })
        : server.fetch(input, init);
    const asked = io(['--ollama', 'Loves jazz'], { fetch: tags });
    expect(await run(asked.io)).toBe(0);
    expect(asked.err[0]).toContain('llama3.1');
  });

  it('shows the help with no facts', async () => {
    const { io: cli, out } = io([]);
    expect(await run(cli)).toBe(2);
    expect(out[0]).toContain('Usage:');
  });
});
