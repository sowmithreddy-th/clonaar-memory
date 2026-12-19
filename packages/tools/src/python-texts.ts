import { answeringRules } from './answering.js';
import { inputSchemas, LIMITS } from './schemas.js';
import {
  askDescription,
  instructionParts,
  listMemoriesDescription,
  listPeopleDescription,
  recallDescription,
  saveDescription,
  TOOL_NAMES,
} from './texts.js';
import { memoryTools } from './tools.js';

const APP = '{app}';
const MAX = 987_654;

/**
 * The tool texts as the Python package reads them (`python/src/clonaar_memory/tools/texts.json`),
 * with `{app}` and `{max_people}` left for Python to fill in. Not part of the public API.
 */
export function pythonTexts(): string {
  const options = { appName: APP, maxPeople: MAX };
  const fill = (text: string) => text.replaceAll(String(MAX), '{max_people}');
  const schemas = inputSchemas(MAX);
  return `${JSON.stringify(
    {
      $comment:
        'Written by packages/tools/scripts/write-python-texts.mjs from the TypeScript tools. Do not edit.',
      names: TOOL_NAMES,
      instructions: {
        holds: `${APP} keeps the user's memories.`,
        holds_with_people: `${APP} keeps the user's memories and what the people the user knows (family, friends, colleagues) have chosen to share about themselves.`,
        parts: instructionParts(options),
      },
      descriptions: {
        save: saveDescription(options),
        recall: recallDescription(options),
        ask: fill(askDescription(options)),
        listPeople: listPeopleDescription(),
        listMemories: listMemoriesDescription(options),
      },
      // The ask schema's maxItems is filled in by Python from max_people.
      input_schemas: {
        ...schemas,
        ask: {
          ...schemas.ask,
          properties: {
            ...schemas.ask.properties,
            people: { ...schemas.ask.properties.people, maxItems: null },
          },
        },
      },
      limits: LIMITS,
      answering_rules: answeringRules('{name}'),
      // What the TypeScript tools give for one app, so the Python tests can check Python gives the same.
      example: example(),
    },
    null,
    2,
  )}\n`;
}

function example() {
  const noop = async () => [];
  const tools = memoryTools({
    appName: 'Acme',
    maxPeople: 4,
    store: { save: noop, recall: noop, findPeople: noop, listPeople: noop, listMemories: noop },
  });
  return {
    app_name: 'Acme',
    max_people: 4,
    instructions: tools.instructions,
    tools: tools.anthropic(),
    answering_rules_for: 'Sam',
    answering_rules: answeringRules('Sam'),
  };
}
