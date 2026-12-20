import type { ReadyMadeStore } from '@clonaar/tools';
import { ME } from './home.js';

/**
 * The people in the README, with the placements the filter gave their facts, so the demo needs no
 * model: you, and three friends who share with you. Sam's loan is private, so it never reaches you.
 */
export const DEMO_PEOPLE = [
  {
    id: 'arun',
    name: 'Arun',
    facts: [
      { text: 'Prefers quiet restaurants where conversation is easy', placement: 'shared' },
      { text: 'Is training for the 2027 Boston Marathon', placement: 'shared' },
      { text: 'Is into thriller movies that keep you guessing', placement: 'shared' },
    ],
  },
  {
    id: 'sam',
    name: 'Sam',
    facts: [
      { text: "Can't handle spicy food", placement: 'shared' },
      { text: 'Only kept up running after moving it to before work', placement: 'shared' },
      { text: 'Is saving to pay off an education loan', placement: 'private' },
    ],
  },
  {
    id: 'lena',
    name: 'Lena',
    facts: [
      { text: 'Is vegan: no meat, fish, eggs or dairy', placement: 'shared' },
      { text: 'Loves anything with lots of veg, and good bread', placement: 'shared' },
      {
        text: 'Kept up Thursday yoga for two years by booking it with a friend',
        placement: 'shared',
      },
    ],
  },
] as const;

/** Questions that show the demo, as the README asks them. */
export const DEMO_QUESTIONS = [
  'Saturday dinner with Arun, Sam and Lena: Thai, steakhouse or Italian?',
  'A birthday gift for Arun under $100?',
  'I keep failing to fit exercise in. What worked for Sam and Lena?',
];

/** Fills a store with the demo's people, each sharing with you. Safe to run again. */
export async function seedDemo(store: ReadyMadeStore): Promise<void> {
  store.addPerson(ME, 'You');
  for (const person of DEMO_PEOPLE) {
    store.addPerson(person.id, person.name);
    store.share(person.id, ME);
    await store.save({ userId: person.id }, person.facts);
  }
}
