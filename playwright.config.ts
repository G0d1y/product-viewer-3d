import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: 3,
  timeout: 20_000,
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
