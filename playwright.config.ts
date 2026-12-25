import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  // Without a graphics card two games at once draw about two frames a second, and a step such as getting a code takes up to ten of them.
  expect: { timeout: 20_000 },
  use: { channel: 'chrome', baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  // The real server with a database of its own, serving the built game.
  webServer: { command: 'npm run build && npx wrangler dev --local --port 4173 --persist-to test-results/server', port: 4173, reuseExistingServer: true, timeout: 180_000, env: { CI: '1', WRANGLER_SEND_METRICS: 'false' } },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
