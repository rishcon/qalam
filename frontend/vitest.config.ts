import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    // The persistent module cache intermittently broke the first run after a source change
    // ("Cannot read properties of undefined (reading 'config')" in every file).
    fsModuleCache: false,
  },
});
