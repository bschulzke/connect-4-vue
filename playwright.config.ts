import { defineConfig, devices } from '@playwright/test';

// End-to-end tests against the built app (run `npm run e2e`, which builds first).
// tests/e2e/server.mjs serves dist/ and the iframe harness; see the comment there.
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
  webServer: {
    command: 'node tests/e2e/server.mjs',
    url: 'http://localhost:4310/connect-4-vue/',
    reuseExistingServer: !process.env.CI,
  },
});
