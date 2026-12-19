import { askDescription, instructions, saveDescription, type ToolKey } from '@clonaar/tools';

/**
 * The wordings a run compares. `shipped` is always what `@clonaar/tools` ships. `previous` is the
 * wording it replaced, kept so a run shows what the change bought; `candidate` is for trying a new
 * one (edit CANDIDATE below, then run `--arms shipped,candidate`).
 */
export interface Wording {
  readonly arm: string;
  readonly instructions: string;
  readonly save: string;
  readonly ask: string;
}

const OFFERED: ToolKey[] = ['save', 'recall', 'ask'];

export function shipped(app: string): Wording {
  return {
    arm: 'shipped',
    instructions: instructions({ appName: app }, OFFERED),
    save: saveDescription({ appName: app }),
    ask: askDescription({ appName: app }),
  };
}

/**
 * The earlier wording. Its save text told the assistant to "Call save_memories whenever..."; its
 * ask text asked for the tool "BEFORE searching the web" but never said the person need not be
 * known to the app first, and in the first measurement the model skipped "What should I get Rahul
 * for his birthday?" every time, unsure whether Rahul was there.
 */
export function previous(app: string): Wording {
  const now = shipped(app);
  const saveRest = now.save.split('\n\n').slice(2).join('\n\n');
  const askRest = now.ask.split('\n\n').slice(2).join('\n\n');
  return {
    arm: 'previous',
    instructions: [
      `${app} is the user's personal memory, and this connector lets you save what you learn about the user into it, so ${app} knows them too.`,
      'Call save_memories whenever the user tells you something lasting about themselves (a preference, a like or dislike, how they eat, live, work or travel, a goal, a decision, an important person or place in their life) and whenever they ask you to remember something or to save it to ' +
        `${app}. Save only what the user says in this conversation, one fact per entry, keeping the exact names, brands, models, numbers and dates they gave.`,
      "recall_my_memories reads the user's own facts that bear on a plan, recommendation, choice or decision for them.",
      'When the answer depends on what people the user knows are like (a gift for someone, a dinner or a trip with them, what they would pick, how they handled something), ask about them with ask_about_people, everyone the plan is for in one call: it returns what each chose to share. Never invent what they would say, and do not save what they shared to memory.',
    ].join(' '),
    save: [
      `Save lasting facts about the user to their ${app} memory.`,
      `Call this when the user shares something durable about themselves in this conversation (preferences, likes and dislikes, diet, work, home, routines, goals, plans and trips with their dates, decisions, the people and places that matter to them), or when they ask you to remember something or save it to ${app}.`,
      saveRest,
    ].join('\n\n'),
    ask: [
      `Ask ${app} about people the user knows, and get what each of them has chosen to share about themselves.`,
      'Use it when the answer depends on what those people are like: a gift for someone, a dinner or a trip with them, what they would enjoy or pick, a recommendation from them, or how they handled something the user is facing. Ask it BEFORE searching the web, because their taste decides which results are any good.',
      askRest,
    ].join('\n\n'),
  };
}

/** A wording under test. Starts as the shipped one; edit it, then run `--arms shipped,candidate`. */
export function candidate(app: string): Wording {
  return { ...shipped(app), arm: 'candidate' };
}

export function wording(arm: string, app: string): Wording {
  switch (arm) {
    case 'shipped':
      return shipped(app);
    case 'previous':
      return previous(app);
    case 'candidate':
      return candidate(app);
    default:
      throw new Error(`Unknown arm "${arm}". Use shipped, previous or candidate.`);
  }
}
