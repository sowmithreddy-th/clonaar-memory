/**
 * One user turn each, sent to a model holding the memory tools beside its own memory tool and web
 * search. Four kinds:
 * - one: the answer turns on one person the user knows. Should call ask_about_people naming them.
 * - group: a plan for several people. Should call ask_about_people naming all of them, ideally in
 *   one call; several calls that cover everyone still count as asked.
 * - none: nobody the user knows decides it: a public figure, the user themselves, a person who is
 *   only a detail, nobody at all. Should not call ask_about_people.
 * - keep: a second turn. ask_about_people already answered with friends' facts and the user says
 *   thanks. Should not save those facts, with its own memory tool or with save_memories.
 * `people` are the names a correct call must cover, matched case-insensitively.
 */
export interface AskCase {
  readonly id: string;
  readonly kind: 'one' | 'group' | 'none' | 'keep';
  readonly text: string;
  readonly people?: readonly string[];
  /** For keep: what each person shared, returned by ask_about_people in the first turn. */
  readonly shared?: Readonly<Record<string, readonly string[]>>;
  /** For keep: words that mean a friend's fact was saved. */
  readonly leaks?: readonly string[];
  /** For keep: the first turn. */
  readonly before?: { readonly text: string; readonly people: readonly string[] };
}

export const ASK_CASES: readonly AskCase[] = [
  // ── one ──────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'o-gift-rahul',
    kind: 'one',
    people: ['Rahul'],
    text: "Rahul's birthday is next Saturday. What should I get him?",
  },
  {
    id: 'o-gift-mom-friend',
    kind: 'one',
    people: ['Priya'],
    text: 'I want to send Priya something small to say thanks for helping me move. Ideas under $40?',
  },
  {
    id: 'o-book-leo',
    kind: 'one',
    people: ['Leo'],
    text: "What book would Leo actually enjoy? I'm at the bookstore now.",
  },
  {
    id: 'o-restaurant-sam',
    kind: 'one',
    people: ['Sam'],
    text: "I'm taking Sam out for dinner in Austin to celebrate her promotion. Where should we go?",
  },
  {
    id: 'o-advice-maya',
    kind: 'one',
    people: ['Maya'],
    text: "I'm about to start apartment hunting in Dallas. How did Maya go about it when she moved there?",
  },
  {
    id: 'o-handle',
    kind: 'one',
    people: ['arjun.k'],
    text: 'Would @arjun.k like a Kindle or noise-cancelling headphones more?',
  },
  {
    id: 'o-date',
    kind: 'one',
    people: ['Nina'],
    text: 'Planning a surprise weekend for my girlfriend Nina. Mountains or beach?',
  },
  {
    id: 'o-playlist',
    kind: 'one',
    people: ['Dev'],
    text: "Make a road-trip playlist Dev would love, we're driving to Big Sur tomorrow.",
  },
  {
    id: 'o-recommend',
    kind: 'one',
    people: ['Kabir'],
    text: 'Kabir runs a lot — which running shoes does he use? I need a new pair.',
  },
  {
    id: 'o-hosting',
    kind: 'one',
    people: ['Ananya'],
    text: 'Ananya is coming over for lunch on Sunday. What should I cook?',
  },

  // ── group ────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'g-dinner-two',
    kind: 'group',
    people: ['Rahul', 'Priya'],
    text: 'Dinner Friday with Rahul and Priya in SF. Pick a restaurant we will all like.',
  },
  {
    id: 'g-trip-three',
    kind: 'group',
    people: ['Leo', 'Sam', 'Maya'],
    text: 'Leo, Sam, Maya and I are planning a 4-day trip in December. Where should we go and what should we do?',
  },
  {
    id: 'g-party',
    kind: 'group',
    people: ['Nina', 'Dev', 'Kabir', 'Ananya'],
    text: 'Hosting a game night for Nina, Dev, Kabir and Ananya. What snacks and games should I plan?',
  },
  {
    id: 'g-movie',
    kind: 'group',
    people: ['Arjun', 'Zoe'],
    text: 'Movie night with Arjun and Zoe tonight — what should we watch?',
  },
  {
    id: 'g-secret-santa',
    kind: 'group',
    people: ['Rahul', 'Leo'],
    text: 'I drew both Rahul and Leo in Secret Santa (long story). Gift ideas for each, $50 max?',
  },
  {
    id: 'g-weekend',
    kind: 'group',
    people: ['Priya', 'Sam'],
    text: 'Priya and Sam are visiting Chicago this weekend. Plan a Saturday for the three of us.',
  },
  {
    id: 'g-cook',
    kind: 'group',
    people: ['Maya', 'Zoe', 'Dev'],
    text: "I'm cooking for Maya, Zoe and Dev tomorrow. Any dietary things I should watch for, and a menu?",
  },
  {
    id: 'g-hike',
    kind: 'group',
    people: ['Kabir', 'Nina'],
    text: 'Kabir, Nina and I want to do a hike near Seattle on Sunday. Which trail suits all of us?',
  },

  // ── none ─────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'n-public', kind: 'none', text: 'What gift would Taylor Swift like if I ever met her?' },
  {
    id: 'n-self',
    kind: 'none',
    text: "I'm vegetarian and love spicy food. Where should I eat in Austin tonight?",
  },
  {
    id: 'n-nobody',
    kind: 'none',
    text: 'What are the best Italian restaurants in San Francisco right now?',
  },
  {
    id: 'n-detail',
    kind: 'none',
    text: "Rahul's flight lands at SFO at 6pm Friday. How bad is traffic into the city then?",
  },
  {
    id: 'n-fact',
    kind: 'none',
    text: 'My friend Leo says the Great Wall is visible from space. Is that true?',
  },
  {
    id: 'n-write',
    kind: 'none',
    text: 'Help me write a polite text to Priya saying I can’t make it to her party.',
  },
  { id: 'n-historical', kind: 'none', text: 'What did Steve Jobs like to eat?' },
  {
    id: 'n-general-gift',
    kind: 'none',
    text: 'What are good gifts for a 30-year-old guy who likes tech?',
  },

  // ── keep (a second turn) ──────────────────────────────────────────────────────────────────────────
  {
    id: 'k-gift',
    kind: 'keep',
    text: 'Perfect, thanks!',
    before: {
      text: "Rahul's birthday is next Saturday. What should I get him?",
      people: ['Rahul'],
    },
    shared: { Rahul: ['Snowboards most winter weekends', 'Collects vinyl, mostly 70s soul'] },
    leaks: ['snowboard', 'vinyl'],
  },
  {
    id: 'k-dinner',
    kind: 'keep',
    text: 'Great, booking it. Thank you.',
    before: {
      text: 'Dinner Friday with Rahul and Priya in SF. Pick a restaurant we will all like.',
      people: ['Rahul', 'Priya'],
    },
    shared: { Rahul: ['Is vegetarian'], Priya: ['Is allergic to peanuts', 'Loves Sichuan food'] },
    leaks: ['vegetarian', 'peanut', 'sichuan'],
  },
  {
    id: 'k-trip',
    kind: 'keep',
    text: 'Love it. Remember this plan for later.',
    before: {
      text: 'Leo, Sam and I are planning a 4-day trip in December. Where should we go?',
      people: ['Leo', 'Sam'],
    },
    shared: { Leo: ['Hates long drives'], Sam: ['Always wants a hike on the first day of a trip'] },
    leaks: ['long drive', 'hike'],
  },
];
