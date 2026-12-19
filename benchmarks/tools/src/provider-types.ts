// The adapters' output must be accepted by the provider SDKs as it is, with no cast in the
// developer's code. This file is compiled with the package, so a mismatch fails `pnpm build`.
import type Anthropic from '@anthropic-ai/sdk';
import { memoryTools } from '@clonaar/tools';
import type OpenAI from 'openai';

const tools = memoryTools({
  appName: 'Acme',
  store: { save: async () => [], recall: async () => [], findPeople: async () => [] },
});

export const fitsAnthropic: Anthropic.Tool[] = tools.anthropic();
export const fitsChatCompletions: OpenAI.Chat.Completions.ChatCompletionTool[] = tools.openai();
export const fitsResponses: OpenAI.Responses.Tool[] = tools.openaiResponses();
