import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: process.env.EDGE_TEST
      ? process.env.EDGE_URL || 'http://127.0.0.1:8787'
      : 'http://127.0.0.1:3094',
    // Full Chromium provides the notification store used by the service worker test.
    channel: process.env.CHROME_PATH ? undefined : 'chromium',
    launchOptions: { executablePath: process.env.CHROME_PATH, args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: process.env.EDGE_TEST
    ? undefined
    : {
        command: 'node server/index.ts',
        env: {
          PORT: '3094',
          SQLITE_PATH: ':memory:',
          GROQ_API_KEY: '',
          DATABASE_URL: '',
          REDIS_URL: '',
          NODE_ENV: 'test',
          VAPID_PUBLIC: '',
          VAPID_PRIVATE: '',
          VAPID_SUBJECT: '',
        },
        url: 'http://127.0.0.1:3094/api/health',
      },
})
