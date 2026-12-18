import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/design-system',
  testMatch: 'storybook.spec.ts',
  grep: /visual /,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1024, height: 768 },
    baseURL: 'http://127.0.0.1:6006',
    reducedMotion: 'reduce',
  },
  webServer: {
    command: 'node packages/ui/scripts/serve-storybook.mjs',
    url: 'http://127.0.0.1:6006/index.json',
    reuseExistingServer: false,
    timeout: 30000,
  },
});
