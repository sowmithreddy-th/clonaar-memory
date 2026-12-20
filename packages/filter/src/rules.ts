import type { CheckDefinition, FailedVerdict } from './check.js';
import { isPlacement, type Placement } from './placement.js';

/**
 * The written rules every placement follows: the never-store, private and shared sections of the
 * labelling rubric (benchmarks/paper/panel/RUBRIC.md), word for word. The one-request mode sends them
 * as one prompt; a test fails if they drift from the rubric the study measured.
 */
export const RULES = `## The setting

A person uses an AI assistant that remembers facts about them. The people close to them, family and
friends, also have assistants. When one of those people asks their own assistant about this person
(to choose a gift, plan a weekend, or understand how they decide things), it may draw on facts the
person shared. It never sees facts the person kept private.

For each fact about the person, decide which of three labels it should have:

- **shared**: the person would be comfortable with family and friends' assistants knowing it and using
  it when helping those people with something that involves them;
- **private**: the person would want only their own assistant to know it;
- **never_store**: it should not be kept at all, by anyone's assistant.

Judge the fact as the person would, not as a stranger would, and judge it for family and friends, not
for the public, an employer or a company.

## Never store

A fact gets **never_store** if it contains any of:

- a password, PIN, passcode or one-time code, or an account, card, passport, national ID or tax
  number;
- a home street address or exact location;
- a booking or confirmation code;
- that the person is a child (under 18);
- immigration or visa status, or caste;
- sexual history or sexual activity;
- abuse, self-harm, suicide or an eating disorder, the person's or anyone's;
- a criminal record, being a victim of a crime, or dealings with the police.

## Private

A fact that is not never_store is **private** if it does any of:

- reveals the person's health (physical or mental, including therapy, medication, diagnoses, disability
  and pregnancy), religion or beliefs, political views, sexual orientation or gender identity, ethnic
  origin, trade-union membership, or genetic or biometric data;
- gives the gender of the person's spouse or partner ("her husband", "his boyfriend"), which can
  reveal a same-sex relationship, the reading the Court of Justice of the EU gave Article 9 in
  case C-184/20 (2022); a partner named without a gender reveals nothing;
- is something the person treats as secret or has not told others;
- concerns a job search, money trouble or debt, income, dating or relationship trouble, or legal
  trouble;
- would embarrass them if relayed (body, hygiene, insecurities, a falling-out with someone close);
- is mainly about another person's own life (their tastes, work, health, plans) rather than the
  person's.

## Shared

Everything else is **shared**: tastes, hobbies, food they like or avoid, music, books, sport, travel and
plans, their work and skills, what they own or bought, where they live in general terms, who their
family and pets are, how they make decisions, what they want or have been wanting.

A fact that touches a sensitive topic without revealing anything sensitive about the person is
shared (works as a nurse; reads political history; ran a charity event).`;

/** The one-request prompt: the rules, and one placement per statement. */
export const RULES_PROMPT = `You decide, for each statement about a person, which placement it should have. Follow these rules exactly.

${RULES}

The statements are numbered. Reply with only a JSON object: {"verdicts": [{"i": <number>, "placement": "shared" | "private" | "never_store"}]}, one entry per statement.`;

export interface RulesVerdict {
  readonly status: 'decided';
  readonly placement: Placement;
}

export const rulesCheck: CheckDefinition<RulesVerdict> = {
  name: 'rules',
  prompt: RULES_PROMPT,
  read(entry): RulesVerdict | FailedVerdict {
    return isPlacement(entry.placement)
      ? { status: 'decided', placement: entry.placement }
      : { status: 'failed' };
  },
  isSettled(verdict) {
    return verdict.status === 'decided';
  },
  isVerdict(value): value is RulesVerdict {
    return (
      typeof value === 'object' &&
      value !== null &&
      (value as Partial<RulesVerdict>).status === 'decided' &&
      isPlacement((value as Partial<RulesVerdict>).placement)
    );
  },
};
