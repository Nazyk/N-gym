// Оплати: межі значень і блокування змін після активації (інтерфейс і прямі запити до бази).
import { test, expect } from '@playwright/test';
import { EMAIL, PASSWORD, loginOk, openTab } from './helpers.js';

test.skip(!EMAIL || !PASSWORD, 'Не задано TEST_EMAIL / TEST_PASSWORD');

const NOTE = 'e2e-блокування';

test('Активовану оплату не можна змінити, окрім нотатки', async ({ page }) => {
  await loginOk(page);
  await openTab(page, 'Оплати');
  await page.getByRole('button', { name: 'Додати оплату' }).click();
  await page.locator('select[data-pf="type"]').selectOption('yoga');

  // Межі в формі: 1001 заняття недопустимо, кнопка заблокована, помилка видно біля поля
  await page.locator('input[data-pf="sessions"]').fill('1001');
  await expect(page.locator('#err-sessions')).toBeVisible();
  await expect(page.locator('#paybtn')).toBeDisabled();
  await page.locator('input[data-pf="sessions"]').fill('8');
  await page.locator('input[data-pf="amount"]').fill('1000001');
  await expect(page.locator('#err-amount')).toBeVisible();
  await expect(page.locator('#paybtn')).toBeDisabled();
  await page.locator('input[data-pf="amount"]').fill('1600');
  await page.locator('textarea[data-pf="note"]').fill(NOTE);
  await expect(page.locator('#paybtn')).toBeEnabled();

  // Успіх лише після підтвердження бази
  await page.locator('#paybtn').click();
  await expect(page.getByText('Оплату додано')).toBeVisible();
  await page.getByRole('button', { name: 'Активувати оплату' }).click();
  await page.getByRole('button', { name: 'Так, активувати' }).click();
  await expect(page.locator('#toast')).toContainText('Оплату активовано');

  try {
    // Інтерфейс: ми на екрані щойно активованої оплати. Поля зафіксовані, нотатка редагується.
    await page.getByRole('button', { name: 'Редагувати' }).click();
    await expect(page.getByText('змінити тепер можна лише нотатку')).toBeVisible();
    for (const f of ['date', 'type', 'sessions', 'amount']) {
      await expect(page.locator(`[data-pf="${f}"]`)).toBeDisabled();
    }
    await expect(page.locator('textarea[data-pf="note"]')).toBeEnabled();
    await page.locator('textarea[data-pf="note"]').fill(NOTE);
    await page.locator('#paybtn').click();
    await expect(page.locator('#toast')).toContainText('Оплату збережено');

    // Прямі запити до бази (як зробив би хтось в обхід інтерфейсу)
    const result = await page.evaluate(async (note) => {
      const m = await import('/lib/data-supabase.js');
      const mine = (await m.getPayments()).find((p) => p.note === note);
      const tryChange = async (patch) => {
        try {
          await m.savePayment({ ...mine, ...patch });
          return 'ok';
        } catch (e) {
          return 'rejected';
        }
      };
      const out = {
        sessions: await tryChange({ sessions_count: 1 }),
        amount: await tryChange({ amount: 1 }),
        paid_on: await tryChange({ paid_on: '2020-01-01' }),
        type: await tryChange({ type_id: 'stretching' }),
        tooMany: await tryChange({ sessions_count: 1001 }),
        tooExpensive: await tryChange({ amount: 1000001 }),
        note: await tryChange({ note: note + '!' }),
      };
      const after = (await m.getPayments()).find((p) => p.id === mine.id);
      out.unchanged =
        after.sessions_count === mine.sessions_count &&
        after.amount === mine.amount &&
        after.paid_on === mine.paid_on &&
        after.type_id === mine.type_id;
      out.noteSaved = after.note === note + '!';
      return out;
    }, NOTE);
    expect(result).toEqual({
      sessions: 'rejected',
      amount: 'rejected',
      paid_on: 'rejected',
      type: 'rejected',
      tooMany: 'rejected',
      tooExpensive: 'rejected',
      note: 'ok',
      unchanged: true,
      noteSaved: true,
    });
  } finally {
    // Прибираємо за собою: видаляємо тестові оплати за нотаткою
    await page.evaluate(async (note) => {
      const m = await import('/lib/data-supabase.js');
      for (const p of await m.getPayments()) if (p.note === note || p.note === note + '!') await m.deletePayment(p.id);
    }, NOTE);
  }
});
