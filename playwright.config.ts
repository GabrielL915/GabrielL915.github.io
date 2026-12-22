import process from 'node:process'
import { defineConfig } from '@playwright/test'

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
    channel: 'chrome',
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
    launchOptions: {
      ignoreDefaultArgs: ['--disable-back-forward-cache'],
    },
  },
  webServer: { command: 'pnpm exec astro preview --ignore-lock --port 4332', url: SITE_URL },
})
