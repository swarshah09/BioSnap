import { defineConfig } from 'vitest/config';

// Integration tests use a dedicated database on the local MongoDB (never the dev/demo database).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    env: {
      NODE_ENV: 'test',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/biosnap_test',
      JWT_SECRET: 'test-secret-test-secret',
      DEMO_MODE: 'true',
      AUTH_DISABLED: 'false',
      // The existing suites exercise the retained processed-fuel / manufacturing code, so they run with the flags ON.
      // features.test.ts switches them OFF at runtime to test the current business model.
      FEATURE_PROCESSED_FUEL_SALES: 'true',
      FEATURE_MANUFACTURING: 'true',
      FEATURE_LISTING_MARKETPLACE: 'true', // legacy cart marketplace; bulkOrders.test.ts switches it OFF at runtime
    },
  },
});
