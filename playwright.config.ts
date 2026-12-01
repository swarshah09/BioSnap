import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run against an ISOLATED database (biosnap_e2e_test) that is re-seeded at start,
// with the API on :4100 and the web app on :5273, so they never touch the dev/demo data.
const DB = 'mongodb://127.0.0.1:27017/biosnap_e2e_test';
const API = 'http://127.0.0.1:4100';
const WEB = 'http://127.0.0.1:5273';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: WEB, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /mobile\.spec/ },
    { name: 'mobile', use: { ...devices['Pixel 5'] }, testMatch: /mobile\.spec/ },
  ],
  webServer: [
    {
      command: `sh -c "npx tsx apps/api/src/seed/run.ts --reset && npx tsx apps/api/src/server.ts"`,
      url: `${API}/api/v1/health`,
      timeout: 120_000,
      reuseExistingServer: false,
      env: {
        MONGODB_URI: DB,
        PORT: '4100',
        CLIENT_ORIGINS: WEB,
        DEMO_MODE: 'true',
        AI_PROVIDER: 'demo',
        NODE_ENV: 'development',
      },
    },
    {
      command: 'npm run dev -w apps/web -- --port 5273 --host 127.0.0.1',
      url: WEB,
      timeout: 60_000,
      reuseExistingServer: false,
      env: { VITE_API_TARGET: API },
    },
  ],
});
