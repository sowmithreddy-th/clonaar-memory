import { SENSITIVE_CATEGORIES } from './categories.js';
import { PROMPT_VERSION, SENSITIVITY_PROMPT, SHARING_PROMPT } from './prompts.js';
import { RELATION_PROMPT } from './relation.js';
import { RELEVANCE_PROMPT } from './relevance.js';
import { RULES_PROMPT } from './rules.js';

/**
 * The prompts as the Python filter reads them (`python/src/clonaar_memory/filter/prompts.json`).
 * Not part of the public API.
 */
export function pythonPrompts(): string {
  return `${JSON.stringify(
    {
      $comment:
        'Written by packages/filter/scripts/write-python-prompts.mjs from the TypeScript filter. Do not edit.',
      prompt_version: PROMPT_VERSION,
      sensitivity_prompt: SENSITIVITY_PROMPT,
      sharing_prompt: SHARING_PROMPT,
      relevance_prompt: RELEVANCE_PROMPT,
      relation_prompt: RELATION_PROMPT,
      rules_prompt: RULES_PROMPT,
      sensitive_categories: SENSITIVE_CATEGORIES.map((category) => category.key),
    },
    null,
    2,
  )}\n`;
}
