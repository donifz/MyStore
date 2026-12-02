import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e-screens',
  workers: 1,
  timeout: 180000,
  use: { baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3001' },
  globalSetup: './e2e/setup.ts',
  reporter: 'list',
});
