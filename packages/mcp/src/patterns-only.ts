import { type Filter, findSecret, type PlacementDecision } from '@clonaar/filter';

const NEEDS_MODEL = 'no model was set, so it stays private';

/**
 * The filter to use when no model is available: secrets with a fixed shape (card numbers, PINs,
 * keys) are still refused, and every other fact is kept private, because only a model can tell
 * what may be shared. Nothing is compared or picked: no earlier fact is replaced, and a question
 * about someone gets their first shared facts.
 */
export function patternsOnlyFilter(): Filter {
  const place = (statement: string): PlacementDecision =>
    findSecret(statement) === undefined
      ? { placement: 'private', reasons: [{ kind: 'kept_private', note: NEEDS_MODEL }] }
      : { placement: 'never_store', reasons: [{ kind: 'never_store' }] };
  return {
    place: async (statement) => place(statement),
    placeMany: async (statements) => statements.map(place),
    relateMany: async (statements) => statements.map(() => ({ relation: 'separate' as const })),
    selectRelevant: async (_question, facts, max) =>
      facts.slice(0, Math.max(0, max)).map((_fact, index) => index),
  };
}
