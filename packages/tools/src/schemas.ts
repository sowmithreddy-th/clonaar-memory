/** Sizes every tool input is checked against before your store sees it. */
export const LIMITS = {
  statementsPerCall: 50,
  statementLength: 1_000,
  personLength: 320,
} as const;

/**
 * The JSON Schema subset these tools use, accepted by every provider. A type, not an interface, and
 * with mutable arrays, so it fits the provider SDKs' own tool types (an open object with string[]).
 */
export type InputSchema = {
  readonly type: 'object';
  readonly properties: Record<string, PropertySchema>;
  readonly required?: string[];
  readonly additionalProperties: false;
};

export type PropertySchema =
  | {
      readonly type: 'string';
      readonly description?: string;
      readonly minLength?: number;
      readonly maxLength?: number;
      readonly enum?: string[];
    }
  | {
      readonly type: 'array';
      readonly description?: string;
      readonly items: {
        readonly type: 'string';
        readonly minLength: number;
        readonly maxLength: number;
      };
      readonly minItems: number;
      readonly maxItems: number;
    };

export function inputSchemas(maxPeople: number) {
  const question = (description: string): PropertySchema => ({
    type: 'string',
    description,
    minLength: 1,
    maxLength: LIMITS.statementLength,
  });
  return {
    save: {
      type: 'object',
      properties: {
        statements: {
          type: 'array',
          description: 'One fact about the user per item.',
          items: { type: 'string', minLength: 1, maxLength: LIMITS.statementLength },
          minItems: 1,
          maxItems: LIMITS.statementsPerCall,
        },
      },
      required: ['statements'],
      additionalProperties: false,
    },
    recall: {
      type: 'object',
      properties: { question: question("The user's request.") },
      required: ['question'],
      additionalProperties: false,
    },
    ask: {
      type: 'object',
      properties: {
        people: {
          type: 'array',
          description: 'Everyone the question is about, by name or handle, as the user named them.',
          items: { type: 'string', minLength: 1, maxLength: LIMITS.personLength },
          minItems: 1,
          maxItems: maxPeople,
        },
        question: question("The user's question."),
      },
      required: ['people', 'question'],
      additionalProperties: false,
    },
    listPeople: { type: 'object', properties: {}, additionalProperties: false },
    listMemories: {
      type: 'object',
      properties: {
        placement: {
          type: 'string',
          enum: ['shared', 'private'],
          description: 'Only this placement.',
        },
      },
      additionalProperties: false,
    },
  } satisfies Record<string, InputSchema>;
}

/** Checks `input` against `schema`; returns what is wrong, or `undefined` when it fits. */
export function validate(schema: InputSchema, input: unknown): string | undefined {
  const value = input ?? {};
  if (typeof value !== 'object' || Array.isArray(value)) {
    return 'The input must be an object.';
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!(key in schema.properties)) {
      return `Unknown field "${key}".`;
    }
  }
  for (const key of schema.required ?? []) {
    if (record[key] === undefined) {
      return `"${key}" is required.`;
    }
  }
  for (const [key, property] of Object.entries(schema.properties)) {
    const field = record[key];
    if (field === undefined) {
      continue;
    }
    if (property.type === 'string') {
      const problem = checkString(key, field, property.minLength, property.maxLength);
      if (problem) return problem;
      if (property.enum && !property.enum.includes(field as string)) {
        return `"${key}" must be one of ${property.enum.join(', ')}.`;
      }
    } else {
      if (!Array.isArray(field)) {
        return `"${key}" must be a list.`;
      }
      if (field.length < property.minItems || field.length > property.maxItems) {
        return `"${key}" must hold ${property.minItems} to ${property.maxItems} items.`;
      }
      for (const item of field) {
        const problem = checkString(
          `${key} item`,
          item,
          property.items.minLength,
          property.items.maxLength,
        );
        if (problem) return problem;
      }
    }
  }
  return undefined;
}

function checkString(
  label: string,
  value: unknown,
  min: number | undefined,
  max: number | undefined,
): string | undefined {
  if (typeof value !== 'string') {
    return `"${label}" must be text.`;
  }
  const length = value.trim().length;
  if (min !== undefined && length < min) {
    return `"${label}" must not be empty.`;
  }
  if (max !== undefined && value.length > max) {
    return `"${label}" must be at most ${max} characters.`;
  }
  return undefined;
}
