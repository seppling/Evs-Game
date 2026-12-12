import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  reporter: 'list',
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
  use: { baseURL: 'http://localhost:4173' },
  projects: [
    { name: 'chromium', testMatch: 'smoke.spec.ts', use: { ...devices['Desktop Chrome'] } },
    // An iPhone held sideways: phone screen size, touch and user agent, run in Chromium (the browser CI installs).
    { name: 'iphone', testMatch: 'touch.spec.ts', use: { ...devices['iPhone 13 landscape'], defaultBrowserType: 'chromium' } },
  ],
});
