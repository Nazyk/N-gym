// Доступність (WCAG 2.2 AA): автоперевірка axe-core на основних екранах + ручні сценарії клавіатури й підписів.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { EMAIL, PASSWORD, login, openTab } from './helpers.js';

test.skip(!EMAIL || !PASSWORD, 'Не задано TEST_EMAIL / TEST_PASSWORD');
test.describe.configure({ mode: 'serial' });

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function scan(page, name) {
  const res = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const bad = res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
  expect(bad, `axe: ${name}`).toEqual([]);
}
async function start(page) {
  await page.goto('/');
  await page.locator('#em, .tabs').first().waitFor();
  if (await page.locator('#em').count()) { await login(page); await page.locator('.tabs').waitFor(); }
}
const focusedName = (page) => page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent?.trim().slice(0, 40) || document.activeElement?.tagName);

test('Екран входу: axe і підписи полів', async ({ page }) => {
  await page.goto('/');
  if (!(await page.locator('#em').count())) test.skip(true, 'Демо без входу');
  await expect(page.getByLabel('Пошта')).toBeVisible();
  await expect(page.getByLabel('Пароль')).toBeVisible();
  await scan(page, 'вхід');
  await page.getByLabel('Пошта').fill('abc');
  await expect(page.getByLabel('Пошта')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#emerr')).toBeVisible();
  await scan(page, 'вхід з помилкою');
});

test('Головна, історія, оплати: axe і структура', async ({ page }) => {
  await start(page);
  await expect(page.locator('main#app')).toHaveCount(1);
  await expect(page.locator('nav[aria-label="Розділи"] [aria-current="page"]')).toHaveText('Головна');
  await scan(page, 'головна');
  await page.getByRole('button', { name: 'Місяць', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Місяць', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await openTab(page, 'Історія');
  await scan(page, 'історія');
  await openTab(page, 'Оплати');
  await scan(page, 'оплати');
});

test('Екран «Акаунт»: заголовок, видалення з підтвердженням, назад', async ({ page }) => {
  await start(page);
  const av = page.getByRole('button', { name: 'Акаунт' });
  await av.click();
  await expect(page.getByRole('heading', { name: 'Акаунт', level: 1 })).toBeFocused();
  await scan(page, 'акаунт');
  const del = page.getByRole('button', { name: 'Видалити акаунт' });
  await del.click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ні' })).toBeFocused();
  await scan(page, 'акаунт: підтвердження видалення');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(del).toBeFocused();
  await page.getByRole('button', { name: 'Назад' }).click();
  await expect(page.locator('nav[aria-label="Розділи"] [aria-current="page"]')).toHaveText('Головна');
});

test('Форма тренування: підписи, помилки, фокус, підтвердження', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Додати тренування' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Додати тренування' })).toBeFocused();
  // Поля мають програмні підписи
  await expect(page.getByLabel('Дата')).toBeVisible();
  const type = page.getByLabel('Тип тренування');
  await expect(type).toHaveAttribute('aria-required', 'true');
  // Кнопка неактивна, причина є в описі
  const btn = page.locator('#mainbtn');
  await expect(btn).toBeDisabled();
  await expect(page.locator('#mainhint')).toContainText('оберіть тип тренування');
  await scan(page, 'форма тренування (порожня)');
  // Обираємо кардіо без тривалості: поле з помилкою отримує aria-invalid і опис
  await type.selectOption({ label: 'Кардіо' });
  await expect(page.getByLabel('Вид кардіо')).toBeVisible();
  await expect(page.getByLabel('Тривалість, хв')).toBeVisible();
  await scan(page, 'форма кардіо');
  await page.getByLabel('Вид кардіо').selectOption({ index: 1 });
  await page.getByLabel('Тривалість, хв').fill('30');
  await expect(btn).toBeEnabled();
  await expect(page.locator('#mainhint')).toHaveText('');
  await page.getByLabel('Тривалість, хв').fill('');
  await expect(btn).toBeDisabled();
  await expect(page.locator('#mainhint')).toContainText('вкажіть тривалість');
  // Клавіатура: Tab веде до наступного поля, фокус видимий
  await type.focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Вид кардіо')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(type).toBeFocused();
  const outline = await type.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).toBe('solid');
});

test('Тренування, вправа, підходи: axe, підписи, підтвердження видалення', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Додати тренування' }).click();
  await page.getByLabel('Тип тренування').selectOption({ label: 'Full body: груди' });
  await page.locator('#mainbtn').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Тренування додано' })).toBeFocused();
  await scan(page, 'успіх');
  await page.getByRole('button', { name: 'Перейти до тренування' }).click();
  await scan(page, 'сторінка тренування');
  await page.getByRole('button', { name: 'Додати вправу' }).click();
  await expect(page.getByLabel('Вправа')).toBeVisible();
  await expect(page.getByLabel('Повтори, підхід 1 (обов\'язково)')).toBeVisible();
  await expect(page.getByLabel('Вага в кілограмах, підхід 1 (необов\'язково)')).toBeVisible();
  await page.getByLabel('Вправа').selectOption({ index: 1 });
  await scan(page, 'форма вправи');
  // Без повторів кнопка неактивна, причину читає диктор
  await expect(page.locator('#mainbtn')).toBeDisabled();
  await expect(page.locator('#mainhint')).toContainText('повтори');
  await page.getByLabel('Повтори, підхід 1 (обов\'язково)').fill('10');
  await page.getByRole('button', { name: 'Додати підхід' }).click();
  await expect(page.getByLabel('Повтори, підхід 2 (обов\'язково)')).toBeVisible();
  await page.getByLabel('Прибрати підхід 2').click();
  await page.getByRole('button', { name: 'Зберегти вправу' }).click();
  await expect(page.locator('.card')).toHaveCount(1);
  // Редагування і діалог видалення
  await page.getByRole('button', { name: 'Редагувати' }).click();
  const del = page.getByRole('button', { name: 'Видалити тренування' });
  await del.click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Ні' })).toBeFocused();
  await scan(page, 'підтвердження видалення');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(del).toBeFocused();
  await del.click();
  await dialog.getByRole('button', { name: 'Ні' }).click();
  await expect(del).toBeFocused();
  // прибираємо тестове тренування
  await del.click();
  await dialog.getByRole('button', { name: 'Так, видалити' }).click();
  await expect(page.locator('.tabs')).toBeVisible();
});

test('Оплата: форма, успіх, деталі, активація (axe)', async ({ page }) => {
  await start(page);
  try {
  await openTab(page, 'Оплати');
  await page.getByRole('button', { name: 'Додати оплату' }).click();
  await expect(page.getByLabel('Дата оплати')).toBeVisible();
  await expect(page.getByLabel('Кількість занять')).toHaveAttribute('aria-required', 'true');
  await page.locator('#pf-type').selectOption({ label: 'Йога' });
  await page.getByLabel('Кількість занять').fill('1001');
  await expect(page.getByLabel('Кількість занять')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#err-sessions')).toBeVisible();
  await expect(page.locator('#mainhint')).toContainText('неактивна');
  await scan(page, 'форма оплати з помилкою');
  await page.getByLabel('Кількість занять').fill('8');
  await expect(page.getByLabel('Кількість занять')).not.toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Нотатка').fill('a11y-перевірка');
  await page.locator('#paybtn').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Оплату додано' })).toBeFocused();
  await scan(page, 'успіх оплати');
  await page.getByRole('button', { name: 'Активувати оплату' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await scan(page, 'підтвердження активації');
  await page.getByRole('button', { name: 'Так, активувати' }).click();
  await expect(page.locator('#toast')).toContainText('Оплату активовано');
  await scan(page, 'деталі оплати');
  // Старий статус зникає з дерева доступності
  await expect(page.locator('#toast')).toHaveText('', { timeout: 5000 });
  } finally {
    // Прибираємо за собою: видаляємо тестові оплати за нотаткою
    await page.evaluate(async (note) => {
      const m = await import('/lib/data-supabase.js');
      for (const p of await m.getPayments()) if (p.note === note) await m.deletePayment(p.id);
    }, 'a11y-перевірка');
  }
});
