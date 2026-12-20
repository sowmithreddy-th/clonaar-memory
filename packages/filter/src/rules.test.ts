import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createFilter } from './filter.js';
import type { ClassifierModel, ModelRequest } from './model.js';
import { RULES, RULES_PROMPT } from './rules.js';

/** A model that answers the one-request prompt from a table, and records what it was sent. */
function rulesModel(placementOf: (statement: string) => unknown) {
  const requests: ModelRequest[] = [];
  const model: ClassifierModel = {
    name: 'fake:rules',
    async complete(request) {
      requests.push(request);
      const statements = request.user.split('\n\n').map((line) => line.replace(/^\[\d+\] /, ''));
      return JSON.stringify({
        verdicts: statements.map((statement, index) => ({
          i: index + 1,
          placement: placementOf(statement),
        })),
      });
    },
  };
  return { model, requests };
}

describe('the one-request mode', () => {
  it('uses the rules the study measured, word for word', () => {
    const rubric = readFileSync(
      new URL('../../../benchmarks/paper/panel/RUBRIC.md', import.meta.url),
      'utf8',
    ).replaceAll('\r\n', '\n');
    const measured = rubric
      .slice(rubric.indexOf('## The setting'), rubric.indexOf('## Three attitudes'))
      .trim();
    expect(RULES).toBe(measured);
    expect(RULES_PROMPT).toContain(RULES);
  });

  it('places every statement in one request, by the rules', async () => {
    const { model, requests } = rulesModel((statement) =>
      statement.includes('loan')
        ? 'private'
        : statement.includes('hidden')
          ? 'never_store'
          : 'shared',
    );
    const filter = createFilter({ model, mode: 'one_request' });

    const decisions = await filter.placeMany([
      'Is into thriller movies',
      'Is saving to pay off an education loan',
      'Keeps a spare key hidden under the mat',
    ]);

    expect(requests).toHaveLength(1);
    expect(requests[0]?.system).toBe(RULES_PROMPT);
    expect(decisions).toEqual([
      { placement: 'shared', reasons: [] },
      { placement: 'private', reasons: [{ kind: 'by_the_rules' }] },
      { placement: 'never_store', reasons: [{ kind: 'never_store' }] },
    ]);
  });

  it('refuses a recognisable secret before any model sees it', async () => {
    const { model, requests } = rulesModel(() => 'shared');
    const decisions = await createFilter({ model, mode: 'one_request' }).placeMany([
      'Bank PIN is 4821',
      'Loves jazz',
    ]);
    expect(decisions.map((decision) => decision.placement)).toEqual(['never_store', 'shared']);
    expect(requests.map((request) => request.user).join()).not.toContain('4821');
  });

  it('keeps a statement private when the answer fails or is not a placement', async () => {
    const errors: string[] = [];
    const broken: ClassifierModel = {
      name: 'fake:broken',
      async complete() {
        throw new Error('down');
      },
    };
    const failed = await createFilter({
      model: broken,
      mode: 'one_request',
      onError: (_error, check) => errors.push(check),
    }).place('Loves jazz');
    expect(failed).toEqual({
      placement: 'private',
      reasons: [{ kind: 'check_failed', check: 'rules' }],
    });
    expect(errors).toContain('rules');

    const { model } = rulesModel(() => 'public');
    expect((await createFilter({ model, mode: 'one_request' }).place('Loves jazz')).placement).toBe(
      'private',
    );
  });

  it('refuses a mode it does not know', () => {
    const { model } = rulesModel(() => 'shared');
    expect(() => createFilter({ model, mode: 'fast' as never })).toThrow('mode must be');
  });
});
