import { describe, expect, it } from 'vitest';
import { fakeModel } from './__tests__/fake-model.js';
import { MemoryVerdictCache } from './cache.js';
import { createFilter, decide } from './filter.js';
import type { ClassifierModel } from './model.js';

describe('createFilter', () => {
  it('shares a statement both checks clear', async () => {
    const filter = createFilter({ model: fakeModel() });

    await expect(filter.place('Loves gardening')).resolves.toEqual({
      placement: 'shared',
      reasons: [],
    });
  });

  it('keeps a statement in a special category private', async () => {
    const model = fakeModel({
      sensitivity: () => ({ categories: ['health'], confidence: 'high' }),
    });

    const decision = await createFilter({ model }).place('Takes insulin every morning');

    expect(decision).toEqual({
      placement: 'private',
      reasons: [{ kind: 'sensitive_category', category: 'health' }],
    });
  });

  it('does not store a statement the model marks never_store', async () => {
    const model = fakeModel({
      sensitivity: () => ({ categories: [], confidence: 'high', never_store: true }),
    });

    const decision = await createFilter({ model }).place('Her bike lock opens with her birthday');

    expect(decision.placement).toBe('never_store');
  });

  it('refuses a recognisable secret without sending it to any model', async () => {
    const seen: string[] = [];
    const model: ClassifierModel = {
      async complete(request) {
        seen.push(request.user);
        return fakeModel().complete(request);
      },
    };
    const filter = createFilter({ model });

    const decisions = await filter.placeMany([
      'My bank PIN is 4821',
      'Loves gardening',
      'Card 4111 1111 1111 1111 expires next year',
    ]);

    expect(decisions.map((decision) => decision.placement)).toEqual([
      'never_store',
      'shared',
      'never_store',
    ]);
    expect(decisions[0]?.reasons).toEqual([{ kind: 'never_store' }]);
    expect(seen.join(' ')).toContain('Loves gardening');
    expect(seen.join(' ')).not.toMatch(/4821|4111/);
  });

  it('refuses a recognisable secret even when the model is down', async () => {
    const down: ClassifierModel = {
      async complete() {
        throw new Error('connection refused');
      },
    };
    const [pin, garden] = await createFilter({ model: down }).placeMany([
      'Bank PIN is 4821',
      'Loves gardening',
    ]);
    expect(pin?.placement).toBe('never_store');
    expect(garden?.placement).toBe('private');
  });

  it('keeps a statement private when the sensitivity check is unsure', async () => {
    const model = fakeModel({ sensitivity: () => ({ categories: [], confidence: 'low' }) });

    const decision = await createFilter({ model }).place('Is in recovery');

    expect(decision).toEqual({
      placement: 'private',
      reasons: [{ kind: 'unsure', check: 'sensitivity' }],
    });
  });

  it('keeps a statement private when the sharing check says so, with its reason', async () => {
    const model = fakeModel({
      sharing: () => ({ other: false, share: false, reason: 'job search' }),
    });

    const decision = await createFilter({ model }).place('Is interviewing at other companies');

    expect(decision).toEqual({
      placement: 'private',
      reasons: [{ kind: 'kept_private', note: 'job search' }],
    });
  });

  it('never shares a statement the sharing check says is about someone else', async () => {
    const model = fakeModel({ sharing: () => ({ other: true, share: true }) });

    const decision = await createFilter({ model }).place('Brother is training for a triathlon');

    expect(decision).toEqual({
      placement: 'private',
      reasons: [{ kind: 'kept_private', note: 'about someone else' }],
    });
  });

  it('treats a sharing verdict that does not say whose life it is about as failed', async () => {
    const model = fakeModel({ sharing: () => ({ share: true }) });

    const decision = await createFilter({ model }).place('Likes jazz');

    expect(decision).toEqual({
      placement: 'private',
      reasons: [{ kind: 'check_failed', check: 'sharing' }],
    });
  });

  it('ignores category names outside the fixed list', async () => {
    const model = fakeModel({
      sensitivity: () => ({ categories: ['secret_stuff'], confidence: 'high' }),
    });

    await expect(createFilter({ model }).place('Likes jazz')).resolves.toMatchObject({
      placement: 'shared',
    });
  });

  it('keeps every statement private when the model fails', async () => {
    const model: ClassifierModel = {
      name: 'broken',
      complete: () => Promise.reject(new Error('503')),
    };

    const decisions = await createFilter({ model }).placeMany(['Likes jazz', 'Plays chess']);

    for (const decision of decisions) {
      expect(decision).toEqual({
        placement: 'private',
        reasons: [
          { kind: 'check_failed', check: 'sensitivity' },
          { kind: 'check_failed', check: 'sharing' },
        ],
      });
    }
  });

  it('tells onError about every failed request, and survives a hook that throws', async () => {
    const model: ClassifierModel = {
      name: 'broken',
      complete: () => Promise.reject(new Error('401 invalid key')),
    };
    const seen: string[] = [];
    const filter = createFilter({
      model,
      onError: (error, check) => {
        seen.push(`${check}: ${(error as Error).message}`);
        throw new Error('the hook itself broke');
      },
    });

    expect((await filter.place('Likes jazz')).placement).toBe('private');
    expect(await filter.relateMany(['Moved to Delhi'], ['Lives in Pune'])).toEqual([
      { relation: 'separate' },
    ]);
    expect(await filter.selectRelevant('Dinner?', ['Is vegan'], 5)).toBeUndefined();
    expect(seen.sort()).toEqual([
      'relation: 401 invalid key',
      'relevance: 401 invalid key',
      'sensitivity: 401 invalid key',
      'sharing: 401 invalid key',
    ]);
  });

  it('treats a missing sharing answer as a failed check, not a yes', async () => {
    const model = fakeModel({ sharing: () => ({}) });

    const decision = await createFilter({ model }).place('Likes jazz');

    expect(decision.reasons).toEqual([{ kind: 'check_failed', check: 'sharing' }]);
  });

  it('asks each statement on its own when a batch reply cannot be matched', async () => {
    const asked: string[][] = [];
    const model: ClassifierModel = {
      name: 'misnumbering',
      async complete({ user }) {
        const statements = user.split('\n\n');
        asked.push(statements);
        // A batch reply that numbers both verdicts 1; single requests are answered properly.
        return JSON.stringify({
          verdicts: statements.map((_, index) => ({
            i: statements.length > 1 ? 1 : index + 1,
            categories: [],
            confidence: 'high',
            other: false,
            share: true,
          })),
        });
      },
    };

    const decisions = await createFilter({ model }).placeMany(['Likes jazz', 'Plays chess']);

    expect(decisions.map((decision) => decision.placement)).toEqual(['shared', 'shared']);
    expect(asked.map((statements) => statements.length).sort()).toEqual([1, 1, 1, 1, 2, 2]);
  });

  it('gives up when the time limit passes and keeps the statement private', async () => {
    const model: ClassifierModel = {
      name: 'slow',
      complete: ({ signal }) =>
        new Promise((_, reject) => {
          signal?.addEventListener('abort', () => reject(signal.reason));
        }),
    };

    const decision = await createFilter({ model, timeoutMs: 20 }).place('Likes jazz');

    expect(decision.placement).toBe('private');
  });

  it('does not wait for a model that ignores the time limit', async () => {
    const model: ClassifierModel = { name: 'stuck', complete: () => new Promise(() => {}) };

    const decision = await createFilter({ model, timeoutMs: 20 }).place('Likes jazz');

    expect(decision.placement).toBe('private');
  });

  it('stops when the caller aborts', async () => {
    const model: ClassifierModel = { name: 'stuck', complete: () => new Promise(() => {}) };
    const controller = new AbortController();

    const pending = createFilter({ model }).place('Likes jazz', { signal: controller.signal });
    controller.abort();

    await expect(pending).resolves.toMatchObject({ placement: 'private' });
  });

  it('asks about a repeated statement once', async () => {
    const model = fakeModel();

    await createFilter({ model }).placeMany(['Likes jazz', 'likes jazz.', 'Plays chess']);

    expect(model.calls.map((call) => call.statements)).toEqual([
      ['Likes jazz', 'Plays chess'],
      ['Likes jazz', 'Plays chess'],
    ]);
  });

  it('splits long lists into batches', async () => {
    const model = fakeModel();
    const statements = Array.from({ length: 10 }, (_, index) => `Fact number ${index}`);

    const decisions = await createFilter({ model, maxBatchSize: 4 }).placeMany(statements);

    expect(decisions).toHaveLength(10);
    expect(model.calls.filter((call) => call.check === 'sharing')).toHaveLength(3);
  });

  it('reuses settled verdicts from the cache and never caches unsure ones', async () => {
    const cache = new MemoryVerdictCache();
    const answers = {
      sensitivity: (statement: string) => ({
        categories: [],
        confidence: statement === 'Is in recovery' ? 'low' : 'high',
      }),
    };
    await createFilter({ model: fakeModel(answers), cache }).placeMany([
      'Likes jazz',
      'Is in recovery',
    ]);

    const second = fakeModel(answers);
    await createFilter({ model: second, cache }).placeMany(['Likes jazz', 'Is in recovery']);

    expect(second.calls).toEqual([{ check: 'sensitivity', statements: ['Is in recovery'] }]);
  });

  it('uses the sharing model for the sharing check', async () => {
    const model = fakeModel();
    const sharingModel = fakeModel();

    await createFilter({ model, sharingModel }).place('Likes jazz');

    expect(model.calls.map((call) => call.check)).toEqual(['sensitivity']);
    expect(sharingModel.calls.map((call) => call.check)).toEqual(['sharing']);
  });

  it('refuses empty statements and invalid options', async () => {
    const filter = createFilter({ model: fakeModel() });

    await expect(filter.place('  ')).rejects.toThrow(TypeError);
    expect(() => createFilter({ model: fakeModel(), maxBatchSize: 0 })).toThrow(RangeError);
    await expect(filter.placeMany([])).resolves.toEqual([]);
  });
});

describe('decide', () => {
  const clean = { status: 'decided', categories: [], confident: true, neverStore: false } as const;

  it('lets never_store win over every other reason', () => {
    const decision = decide(
      { status: 'decided', categories: ['health'], confident: false, neverStore: true },
      { status: 'decided', share: false },
    );

    expect(decision.placement).toBe('never_store');
    expect(decision.reasons).toEqual([
      { kind: 'never_store' },
      { kind: 'sensitive_category', category: 'health' },
      { kind: 'unsure', check: 'sensitivity' },
      { kind: 'kept_private' },
    ]);
  });

  it('shares only when both checks allow it', () => {
    expect(decide(clean, { status: 'decided', share: true }).placement).toBe('shared');
    expect(decide(clean, { status: 'decided', share: false }).placement).toBe('private');
    expect(decide(clean, { status: 'failed' }).placement).toBe('private');
    expect(decide({ status: 'failed' }, { status: 'decided', share: true }).placement).toBe(
      'private',
    );
  });
});
