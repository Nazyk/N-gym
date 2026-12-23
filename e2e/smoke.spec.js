// Наскрізні сценарії N-gym (телефонний екран, тестовий акаунт).
import { test, expect } from '@playwright/test';
import { EMAIL, PASSWORD, loginOk, openTab } from './helpers.js';

test.skip(!EMAIL || !PASSWORD, 'Не задано TEST_EMAIL / TEST_PASSWORD');
test.describe.configure({ mode: 'serial' });

test('1. Вхід із сесією показує головну', async ({ page }) => {
  await loginOk(page);
  await expect(page.locator('.tabs .on')).toHaveText('Головна');
});

test('2. Без входу показано лендинг із кнопкою Google і без форми з паролем', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Your workouts');
  await expect(page.getByRole('button', { name: 'Continue with Google' }).first()).toBeVisible();
  await expect(page.locator('#pw, #em')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Privacy policy' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Terms' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Додати тренування' })).toHaveCount(0);
});

test('3. Додати силове тренування з вправою', async ({ page }) => {
  await loginOk(page);
  await page.getByRole('button', { name: 'Додати тренування' }).click();
  await page.locator('select[data-f="type"]').selectOption('full_body_chest');
  await page.locator('#mainbtn').click();
  await expect(page.getByText('Тренування додано')).toBeVisible();
  await page.getByRole('button', { name: 'Перейти до тренування' }).click();
  await page.getByRole('button', { name: 'Додати вправу' }).click();
  await page.locator('select[data-ef="name"]').selectOption({ index: 1 });
  await page.locator('input[data-k="r"]').first().fill('10');
  await page.locator('input[data-k="w"]').first().fill('20');
  await page.getByRole('button', { name: 'Зберегти вправу' }).click();
  await expect(page.locator('#toast')).toContainText('Збережено');
  await expect(page.locator('.card')).toHaveCount(1);
  // Тренування видно в історії (спочатку назад з екрана тренування)
  await page.getByRole('button', { name: 'Назад' }).click();
  await openTab(page, 'Історія');
  // У тестового акаунта накопичуються старі тренування, тому шукаємо рядок саме з вправою (не порожній).
  await expect(
    page
      .locator('.rw', { hasText: 'Full body: груди' })
      .filter({ hasText: /\d+ вправ/ })
      .first(),
  ).toBeVisible();
});

test('4–5. Оплата 8 занять: додати, активувати, лічильник росте', async ({ page }) => {
  await loginOk(page);
  await openTab(page, 'Оплати');
  await page.getByRole('button', { name: 'Додати оплату' }).click();
  await page.locator('select[data-pf="type"]').selectOption('yoga');
  await page.locator('input[data-pf="sessions"]').fill('8');
  await page.locator('#paybtn').click();
  await expect(page.getByText('Оплату додано')).toBeVisible();
  await page.getByRole('button', { name: 'Активувати оплату' }).click();
  await page.getByRole('button', { name: 'Так, активувати' }).click();
  await expect(page.locator('#toast')).toContainText('Оплату активовано');

  // Головна, фільтр «Йога»: пакет на 8 занять
  await page.getByRole('button', { name: 'Назад' }).click();
  await page.locator('.tabs').getByRole('button', { name: 'Головна' }).click();
  await page.locator('select[data-act="group"]').selectOption('yoga');
  const counter = page.locator('.row2 .tile').nth(1).locator('.big');
  await expect(counter).toContainText('з 8');
  const before = Number((await counter.innerText()).match(/^\d+/)[0]);

  // Додаємо заняття йоги, лічильник збільшується на 1
  await page.getByRole('button', { name: 'Додати тренування' }).click();
  await page.locator('select[data-f="type"]').selectOption('yoga');
  await page.locator('input[data-f="duration"]').fill('30');
  await page.locator('#mainbtn').click();
  await expect(page.getByText('Тренування додано')).toBeVisible();
  await page.getByRole('button', { name: 'На головну' }).click();
  await page.locator('select[data-act="group"]').selectOption('yoga');
  await expect(counter).toContainText(`${before + 1} з 8`);
});

test('6. Вихід з акаунта повертає на лендинг', async ({ page }) => {
  await loginOk(page);
  await page.getByRole('button', { name: 'Акаунт' }).click();
  await page.getByRole('button', { name: 'Вийти' }).click();
  await expect(page.locator('#login')).toBeVisible();
});

test('7. Захисні заголовки і CSP не блокують сайт', async ({ page }) => {
  const violations = [];
  page.on('console', (m) => {
    if (/Content Security Policy/i.test(m.text())) violations.push(m.text());
  });
  const res = await page.goto('/');
  expect(res.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(res.headers()['x-frame-options']).toBe('DENY');
  await loginOk(page);
  expect(violations).toEqual([]);
});

test('Політика й умови відкриваються з акаунта, «назад» повертає в застосунок', async ({ page }) => {
  await loginOk(page);
  await page.getByRole('button', { name: 'Акаунт' }).click();
  await page.getByRole('link', { name: 'Політика конфіденційності' }).click();
  await expect(page.getByRole('heading', { name: 'Політика конфіденційності', level: 1 })).toBeVisible();
  await page.locator('#back').click();
  await expect(page.getByRole('button', { name: 'Додати тренування' })).toBeVisible();
  await page.getByRole('button', { name: 'Акаунт' }).click();
  await page.getByRole('link', { name: 'Умови користування' }).click();
  await expect(page.getByRole('heading', { name: 'Умови користування', level: 1 })).toBeVisible();
});
