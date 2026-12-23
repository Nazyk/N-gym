// Спільні дії для тестів. Дані тестового акаунта беремо зі змінних середовища (секрети GitHub), не з коду.
import { expect } from '@playwright/test';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '../config.js';

export const EMAIL = process.env.TEST_EMAIL;
export const PASSWORD = process.env.TEST_PASSWORD;

// Форми з паролем на сайті немає (вхід лише через Google), тому тест отримує сесію напряму від Supabase
// (тестовий акаунт із паролем, секрети GitHub) і кладе її в localStorage до відкриття сторінки.
export async function login(page) {
  if (SUPABASE_URL) {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    });
    if (!res.ok) throw new Error(`Не вдалося отримати сесію тестового акаунта: ${res.status}`);
    const session = await res.json();
    const ref = new URL(SUPABASE_URL).hostname.split('.')[0];
    await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [`sb-${ref}-auth-token`, JSON.stringify(session)]);
  }
  await page.goto('/');
}

export async function loginOk(page) {
  await login(page);
  await expect(page.getByRole('button', { name: 'Додати тренування' })).toBeVisible();
}

export async function openTab(page, name) {
  await page.locator('.tabs').getByRole('button', { name, exact: true }).click();
}
