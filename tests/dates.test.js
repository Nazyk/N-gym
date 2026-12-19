import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidDate, addDays, mondayOf, todayInTz, formatDateUk } from '../lib/dates.js';

test('isValidDate відсікає неіснуючі дати', () => {
  assert.equal(isValidDate('2026-12-19'), true);
  assert.equal(isValidDate('2026-02-30'), false);
  assert.equal(isValidDate('2026-2-3'), false);
  assert.equal(isValidDate(null), false);
});

test('addDays переходить через місяць і рік', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('тиждень починається з понеділка', () => {
  assert.equal(mondayOf('2026-12-14'), '2026-12-14'); // понеділок
  assert.equal(mondayOf('2026-12-19'), '2026-12-14'); // субота
  assert.equal(mondayOf('2026-12-20'), '2026-12-14'); // неділя
  assert.equal(mondayOf('2027-01-01'), '2026-12-28'); // п'ятниця, інший рік
});

test('todayInTz враховує часовий пояс', () => {
  const t = new Date('2026-12-19T23:30:00Z'); // у Києві вже 20 грудня
  assert.equal(todayInTz('Europe/Kyiv', t), '2026-12-20');
  assert.equal(todayInTz('UTC', t), '2026-12-19');
});

test('formatDateUk', () => {
  assert.equal(formatDateUk('2026-12-19'), '19 грудня 2026');
});
