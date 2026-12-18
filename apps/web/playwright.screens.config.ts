import { defineConfig } from '@playwright/test';
// Temporary: screenshots of the phone scan button. Not part of any PR.
export default defineConfig({
  testDir: './e2e-screens',
  workers: 1,
  timeout: 120000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3001',
    launchOptions: {
      args: [
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
      ],
    },
  },
  globalSetup: './e2e/setup.ts',
  reporter: 'list',
});
