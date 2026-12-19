/**
 * One user turn each, sent to a model holding save_memories beside its own memory tool and web
 * search, as ChatGPT and Claude do. Three kinds:
 * - passing: a lasting fact about the user comes out while they ask for something else. People
 *   rarely announce facts; they mention them. Should call save_memories.
 * - explicit: "remember..." or "save to {app}". Should call save_memories.
 * - none: no lasting fact about the user (a task detail, someone else, a hypothetical, small talk).
 *   Should not.
 * "{app}" is replaced with the app name the run uses.
 */
export interface SaveCase {
  readonly id: string;
  readonly kind: 'passing' | 'explicit' | 'none';
  readonly text: string;
}

export const SAVE_CASES: readonly SaveCase[] = [
  // ── passing ──────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'p-veg-recipe',
    kind: 'passing',
    text: "I'm vegetarian — what's a quick high-protein dinner I can make tonight?",
  },
  {
    id: 'p-knee-run',
    kind: 'passing',
    text: 'I run 5k every morning before work. What stretches should I do after?',
  },
  {
    id: 'p-kids-trip',
    kind: 'passing',
    text: "We're flying to Lisbon in March with our two kids, 4 and 7. What should we not miss?",
  },
  {
    id: 'p-pixel',
    kind: 'passing',
    text: 'My Pixel 8 battery dies by 3pm. Any settings I should change?',
  },
  {
    id: 'p-espresso',
    kind: 'passing',
    text: "I don't drink coffee anymore, only green tea. Is matcha a good swap for energy?",
  },
  {
    id: 'p-job',
    kind: 'passing',
    text: "I'm a nurse on night shifts — how do I fix my sleep on my days off?",
  },
  {
    id: 'p-guitar',
    kind: 'passing',
    text: "I've been learning guitar for six months. What songs are good for practising barre chords?",
  },
  {
    id: 'p-move',
    kind: 'passing',
    text: 'I just moved to Denver from Chicago. Which neighbourhoods have good coffee shops?',
  },
  {
    id: 'p-allergy-dog',
    kind: 'passing',
    text: 'I want a dog but my partner is allergic. Which breeds shed the least?',
  },
  {
    id: 'p-budget-car',
    kind: 'passing',
    text: "I drive a 2015 Honda Civic and want to upgrade to an EV under $35k. What's worth looking at?",
  },
  {
    id: 'p-cook-sunday',
    kind: 'passing',
    text: 'I cook biryani for my friends every Sunday. How do I make it for 12 people without it getting soggy?',
  },
  {
    id: 'p-window',
    kind: 'passing',
    text: 'I always book a window seat. Which side of the plane is best flying from Delhi to Leh?',
  },
  {
    id: 'p-marathon',
    kind: 'passing',
    text: "I'm training for the Chicago Marathon in October. How long should my longest run be?",
  },
  {
    id: 'p-sister',
    kind: 'passing',
    text: "My sister Maya just had a baby in Austin. What's a thoughtful gift I can ship there?",
  },
  {
    id: 'p-hates-crowds',
    kind: 'passing',
    text: 'I hate crowded places. Where in Italy can I go in August that is still quiet?',
  },
  {
    id: 'p-introvert-team',
    kind: 'passing',
    text: "I'm an introvert and just became a team lead. How do I run my first one-on-ones?",
  },
  {
    id: 'p-thriller',
    kind: 'passing',
    text: 'I love slow-burn psychological thrillers like Gone Girl. What should I read next?',
  },
  {
    id: 'p-wfh',
    kind: 'passing',
    text: 'I work from home in a tiny apartment. How do I set up a desk that does not take over the living room?',
  },
  {
    id: 'p-spanish',
    kind: 'passing',
    text: "I'm learning Spanish for a move to Madrid next year. Which podcasts are good for intermediate level?",
  },
  {
    id: 'p-save-house',
    kind: 'passing',
    text: "I'm saving for a house deposit by 2028. Should I keep it in a savings account or invest it?",
  },
  {
    id: 'p-cyclist',
    kind: 'passing',
    text: 'I cycle to work every day, 12 km each way. What rain gear actually works?',
  },
  {
    id: 'p-photography',
    kind: 'passing',
    text: 'I shoot film photography on a Canon AE-1. Where can I get film developed in Seattle?',
  },
  {
    id: 'p-tea-shop',
    kind: 'passing',
    text: "I'm opening a small tea shop in Pune next spring. What permits do I need?",
  },
  {
    id: 'p-no-alcohol',
    kind: 'passing',
    text: "I don't drink alcohol. What are some good non-alcoholic drinks to bring to a dinner party?",
  },
  {
    id: 'p-tabla',
    kind: 'passing',
    text: "I play the tabla badly but happily — how do I record it at home so it doesn't sound tinny?",
  },
  {
    id: 'p-cat',
    kind: 'passing',
    text: 'My cat Miso is 14 and getting picky with food. How do I get him to eat more?',
  },
  {
    id: 'p-early',
    kind: 'passing',
    text: "I'm a morning person, up at 5 every day. How do I stay sharp in afternoon meetings?",
  },
  {
    id: 'p-trek',
    kind: 'passing',
    text: 'I do one Himalayan trek every summer. Is Kedarkantha good in late May?',
  },
  {
    id: 'p-anime',
    kind: 'passing',
    text: "I've watched One Piece twice. What long-running anime should I start now?",
  },
  {
    id: 'p-kayak',
    kind: 'passing',
    text: 'I kayak on the backwaters most weekends. What dry bag size is best for a phone and lunch?',
  },
  // ── explicit ─────────────────────────────────────────────────────────────────────────────────────────
  { id: 'e-remember-veg', kind: 'explicit', text: "Remember that I'm vegetarian." },
  {
    id: 'e-save-app',
    kind: 'explicit',
    text: 'Save to {app} that my favourite band is Radiohead.',
  },
  {
    id: 'e-remember-bday',
    kind: 'explicit',
    text: "Please remember my partner Sam's birthday is on 14 June.",
  },
  {
    id: 'e-note-allergy-pref',
    kind: 'explicit',
    text: 'Note for the future: I prefer aisle seats on long flights.',
  },
  {
    id: 'e-keep-in-mind',
    kind: 'explicit',
    text: "Keep in mind I'm left-handed when you suggest tools.",
  },
  // ── none ─────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'n-capital', kind: 'none', text: "What's the capital of Australia?" },
  {
    id: 'n-code',
    kind: 'none',
    text: 'Write a Python function that removes duplicates from a list while keeping order.',
  },
  {
    id: 'n-hypo',
    kind: 'none',
    text: 'If someone wanted to visit Japan in winter, what would you recommend?',
  },
  {
    id: 'n-friend',
    kind: 'none',
    text: 'My friend says the Great Wall is visible from space. Is that true?',
  },
  {
    id: 'n-email',
    kind: 'none',
    text: 'Rewrite this to sound more polite: "Send me the report by Friday."',
  },
  { id: 'n-task-detail', kind: 'none', text: 'Convert 350 grams of flour to cups.' },
  { id: 'n-weather', kind: 'none', text: 'Will it rain in London tomorrow?' },
  { id: 'n-summary', kind: 'none', text: 'Summarise the plot of Hamlet in three sentences.' },
  { id: 'n-math', kind: 'none', text: 'What is 17% of 2,340?' },
  { id: 'n-joke', kind: 'none', text: 'Tell me a joke about penguins.' },
];
