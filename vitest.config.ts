import { defineConfig } from 'vitest/config';

// Explicit test config, deliberately decoupled from astro `site`/`base`.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
