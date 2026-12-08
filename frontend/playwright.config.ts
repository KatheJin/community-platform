import { defineConfig } from '@playwright/test'

const baseURL = `http://127.0.0.1:${process.env.COMMUNITY_WEB_PORT ?? '15173'}`
export default defineConfig({
  testDir: './e2e',
  use: { baseURL, browserName: 'chromium', actionTimeout: 12000 },
  webServer: {
    command: 'npm run dev',
    url: baseURL,
    reuseExistingServer: false,
  },
})
