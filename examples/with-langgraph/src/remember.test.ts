import { type ClassifierModel, createFilter } from '@clonaar/filter';
import { InMemoryStore } from '@langchain/langgraph';
import { describe, expect, it } from 'vitest';
import { remember, sharedFacts } from './remember.js';

/** Answers the one-request prompt: anything about a loan is private, the rest shared. */
const model: ClassifierModel = {
  name: 'fake',
  async complete(request) {
    const statements = request.user.split('\n\n');
    return JSON.stringify({
      verdicts: statements.map((line, index) => ({
        i: index + 1,
        placement: line.includes('loan') ? 'private' : 'shared',
      })),
    });
  },
};

describe('the filter in front of a LangGraph store', () => {
  it('saves shared and private facts, drops secrets, and shares only the shared ones', async () => {
    const store = new InMemoryStore();
    const filter = createFilter({ model, mode: 'one_request' });

    const results = await Promise.all(
      ['Is into thriller movies', 'Is saving to pay off an education loan', 'Bank PIN is 4821'].map(
        (fact) => remember(store, filter, 'sam', fact),
      ),
    );

    expect(results.map((result) => [result.placement, result.saved])).toEqual([
      ['shared', true],
      ['private', true],
      ['never_store', false],
    ]);
    const all = await store.search(['memories', 'sam'], { limit: 100 });
    expect(all.map((item) => item.value.text).sort()).toEqual([
      'Is into thriller movies',
      'Is saving to pay off an education loan',
    ]);
    expect(await sharedFacts(store, 'sam')).toEqual(['Is into thriller movies']);
  });
});
