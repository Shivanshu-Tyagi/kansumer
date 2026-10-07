import { defineConfig, devices } from '@playwright/test';

// Three independent SPAs, each with its own dev server and its own critical
// path — one Playwright project per app rather than three separate
// Playwright installs, since the flows are simple enough to share one
// config and one `npx playwright test` invocation.
//
// Requires the backend (port 5000) and a local MongoDB replica set already
// running — see backend/README.md. `webServer` below starts each frontend's
// own dev server if it isn't already running (reuseExistingServer picks up
// one you already have open, which is the common case during development).
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'npm run dev',
      cwd: '../admin',
      url: 'http://localhost:3000',
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: 'npm run dev',
      cwd: '../seller',
      url: 'http://localhost:3001',
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: 'npm run dev',
      cwd: '../user',
      url: 'http://localhost:3002',
      reuseExistingServer: true,
      timeout: 60_000,
    },
  ],
  projects: [
    {
      name: 'admin',
      testMatch: /admin\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:3000' },
    },
    {
      name: 'seller',
      testMatch: /seller\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:3001' },
    },
    {
      name: 'user',
      testMatch: /user\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:3002' },
    },
  ],
});
