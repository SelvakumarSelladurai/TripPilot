import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  timeout: 45_000,
  use: {
    baseURL: process.env.TRIPPILOT_TEST_URL ?? 'http://127.0.0.1:8080',
    channel: process.env.PLAYWRIGHT_CHANNEL,
    trace: 'retain-on-failure',
  },
})
