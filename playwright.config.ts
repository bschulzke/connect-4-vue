import { defineConfig, devices } from '@playwright/test';

// End-to-end tests against the built app (run `npm run e2e`, which builds first).
// tests/e2e/server.mjs serves dist/ and the iframe harness; see the comment there.
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  // The AI search is CPU-bound; more parallel browsers just slow each other down.
  workers: 4,
  // Whole games against the AI, and Firefox's slower level-5 hints, need longer than 30 s.
  timeout: 120_000,
  forbidOnly: !!process.env.CI,
  // In CI, also write an HTML report; the workflow uploads it when a test fails.
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    trace: 'retain-on-failure',
  },
  // screenshots.spec.ts rewrites docs/screenshots/, so it has its own project
  // (`npm run e2e:screenshots`) instead of running with the tests.
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: '**/screenshots.spec.ts' },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testIgnore: '**/screenshots.spec.ts' },
    // Safari's engine: the closest to iPhone Safari that CI can run.
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: '**/screenshots.spec.ts' },
    { name: 'screenshots', use: { ...devices['Desktop Chrome'] }, testMatch: '**/screenshots.spec.ts' },
  ],
  webServer: {
    command: 'node tests/e2e/server.mjs',
    url: 'http://localhost:4310/connect-4-vue/',
    reuseExistingServer: !process.env.CI,
  },
});
