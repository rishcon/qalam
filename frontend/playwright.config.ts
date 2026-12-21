import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const backendPython = path.resolve(
  import.meta.dirname,
  '../backend/.venv',
  process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'
);
const storageState = 'e2e/.auth/owner.json';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    serviceWorkers: 'block',
    locale: 'ru-RU',
  },
  webServer: [
    {
      command: `"${backendPython}" ../backend/scripts/run_e2e_server.py`,
      url: 'http://127.0.0.1:8000/api/health',
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'npx vite --port 5173 --strictPort',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
      timeout: 60_000,
    },
  ],
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'auth',
      testMatch: /auth\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'desktop',
      testIgnore: /auth\.(spec|setup)\.ts/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, storageState },
    },
    {
      name: 'mobile',
      testIgnore: /auth\.(spec|setup)\.ts/,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        storageState,
      },
    },
  ],
});
