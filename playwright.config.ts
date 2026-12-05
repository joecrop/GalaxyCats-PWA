import { defineConfig } from '@playwright/test';

// Uses the system Chrome (no browser download). Serves the production build, since the service worker only exists there.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: 0,
  use: { baseURL: 'http://localhost:4174', channel: 'chrome', viewport: { width: 420, height: 800 }, serviceWorkers: 'allow' },
  webServer: { command: 'npm run build && npx vite preview --port 4174 --strictPort', url: 'http://localhost:4174', reuseExistingServer: true, timeout: 120_000 },
});
