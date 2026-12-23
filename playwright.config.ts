import process from 'node:process'
import { defineConfig, devices } from '@playwright/test'

const SITE_URL = 'http://localhost:4332'

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 3,
  timeout: 60_000,
  reporter: process.env.CI
    ? [
        ['list'],
        [
          'html',
          { open: 'never' },
        ],
      ]
    : 'list',
  use: {
    baseURL: SITE_URL,
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chrome',
      testIgnore: 'iphone.spec.ts',
      use: {
        channel: 'chrome',
        launchOptions: {
          ignoreDefaultArgs: ['--disable-back-forward-cache'],
        },
      },
    },
    { name: 'iphone', testMatch: 'iphone.spec.ts', use: devices['iPhone 15'] },
  ],
  webServer: { command: 'pnpm exec astro preview --ignore-lock --port 4332', url: SITE_URL },
})
