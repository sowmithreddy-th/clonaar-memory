import { describe, expect, it } from 'vitest';
import { createFilter } from './filter.js';
import type { ClassifierModel } from './model.js';

describe('the time limit', () => {
  it('reports the statements it stopped before asking, not only the request it cut off', async () => {
    const slow: ClassifierModel = {
      name: 'slow',
      complete: () => new Promise<string>(() => {}), // never answers
    };
    const errors: string[] = [];
    const filter = createFilter({
      model: slow,
      mode: 'one_request',
      maxBatchSize: 1,
      timeoutMs: 50,
      onError: (error) => errors.push(String(error instanceof Error ? error.message : error)),
    });

    const decisions = await filter.placeMany(['Loves jazz', 'Grows tomatoes', 'Runs at dawn']);

    expect(decisions.map((decision) => decision.placement)).toEqual([
      'private',
      'private',
      'private',
    ]);
    expect(
      errors.some((message) => message.includes('Stopped before asking about 2 statements')),
    ).toBe(true);
  });
});
