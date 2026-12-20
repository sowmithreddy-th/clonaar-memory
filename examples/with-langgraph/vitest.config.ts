import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'with-langgraph',
    include: ['src/**/*.test.ts'],
  },
});
