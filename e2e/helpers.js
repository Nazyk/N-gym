// Спільні дії для тестів. Дані тестового акаунта беремо зі змінних середовища (секрети GitHub), не з коду.
import { expect } from '@playwright/test';

export const EMAIL = process.env.TEST_EMAIL;
export const PASSWORD = process.env.TEST_PASSWORD;

export async function login(page, email = EMAIL, password = PASSWORD) {
  await page.goto('/');
  await page.locator('#em').fill(email);
  await page.locator('#pw').fill(password);
  await page.getByRole('button', { name: 'Увійти', exact: true }).click();
}

export async function loginOk(page) {
  await login(page);
  await expect(page.getByRole('button', { name: 'Додати тренування' })).toBeVisible();
}

export async function openTab(page, name) {
  await page.locator('.tabs').getByRole('button', { name, exact: true }).click();
}
