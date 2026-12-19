import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'benchmark-tools',
    include: ['src/**/*.test.ts'],
  },
});
