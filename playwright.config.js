// Налаштування наскрізних (E2E) тестів: робот відкриває сайт у браузері з розміром екрана телефона.
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1, // тести йдуть по черзі: вони працюють з одним тестовим акаунтом
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    ...devices['Pixel 7'],
    trace: 'off',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  // Сайт зі змін цієї гілки/PR піднімається локально. База і вхід реальні (Supabase).
  webServer: {
    command: 'npx --yes serve -l 4173 .',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
});
