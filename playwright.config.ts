import { defineConfig, devices } from '@playwright/test'

// Tests run against the real build, because the content security policy only exists there.
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  webServer: { command: 'npx vite build && npx vite preview', url: 'http://localhost:4173', reuseExistingServer: false },
  projects: [
    { name: 'laptop', use: devices['Desktop Chrome'] },
    { name: 'iphone', use: devices['iPhone 15'] }, // Safari's engine, touch, small screen
  ],
})
