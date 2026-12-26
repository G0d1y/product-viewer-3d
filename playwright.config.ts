import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  // A build server draws without a graphics card, and that is many times slower.
  workers: process.env.CI ? 2 : 3,
  timeout: process.env.CI ? 120_000 : 20_000,
  expect: { timeout: process.env.CI ? 40_000 : 5_000 },
  use: {
    baseURL: 'http://127.0.0.1:5080',
    // Uses the Chrome that is already on this computer. On a build server: npx playwright install chromium
    channel: process.env.CI ? undefined : 'chrome',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] }, // WebGL without a graphics card
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1000, height: 800 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] }, grep: /@phone/ },
  ],
  webServer: { command: 'npx vite', url: 'http://127.0.0.1:5080', reuseExistingServer: true },
})
