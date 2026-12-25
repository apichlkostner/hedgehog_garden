import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Some tests play whole seasons or compute sounds: on a Raspberry Pi 4 that takes longer than the default 5 s.
    testTimeout: 30_000,
  },
});
