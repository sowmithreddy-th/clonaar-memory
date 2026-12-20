import type { Filter, PlacementReason } from '@clonaar/filter';
import type { BaseStore } from '@langchain/langgraph';

/** Places a fact about a user, then saves it in a LangGraph store with its placement. */
export async function remember(store: BaseStore, filter: Filter, userId: string, fact: string) {
  const { placement, reasons } = await filter.place(fact);
  if (placement === 'never_store') return { placement, reasons, saved: false }; // a secret: dropped
  await store.put(['memories', userId], crypto.randomUUID(), { text: fact, placement });
  return { placement, reasons, saved: true };
}

/** What another person's assistant may read about a user: only the facts placed shared. */
export async function sharedFacts(store: BaseStore, userId: string): Promise<string[]> {
  const items = await store.search(['memories', userId], {
    filter: { placement: 'shared' },
    limit: 100,
  });
  return items.map((item) => String(item.value.text));
}

/** A reason in a few words, for printing. */
export function inWords(reasons: readonly PlacementReason[]): string {
  return reasons
    .map((reason) =>
      reason.kind === 'sensitive_category'
        ? reason.category
        : reason.kind === 'kept_private'
          ? (reason.note ?? 'kept private')
          : reason.kind.replaceAll('_', ' '),
    )
    .join(', ');
}
