import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './tests/global-setup.ts',
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://rentora@localhost:5433/rentora_test',
      SESSION_SECRET: 'test-secret-test-secret-test-secret-123456',
      CLIENT_ORIGIN: 'http://localhost:5173',
      STORAGE_DRIVER: 'local',
      EXPOSE_DEV_LINKS: 'true',
      LISTING_MODERATION: 'true',
    },
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
