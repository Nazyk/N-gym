import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizePayments, activePack } from '../lib/payments.js';

const acts = ['2026-12-10', '2026-12-21', '2026-12-28', '2027-01-04'].map((date) => ({ date, type_id: 'yoga' }))
  .concat([{ date: '2026-12-22', type_id: 'stretching' }]);

test('до активації оплата не рахує заняття', () => {
  const s = summarizePayments([{ id: 'a', type_id: 'yoga', sessions_count: 8, paid_on: '2026-12-20', activated_on: null }], acts);
  assert.equal(s[0].state, 'pending');
  assert.equal(s[0].used, 0);
  assert.equal(s[0].remaining, 8);
});

test('активна оплата рахує заняття від дати активації', () => {
  const s = summarizePayments([{ id: 'a', type_id: 'yoga', sessions_count: 8, paid_on: '2026-12-20', activated_on: '2026-12-20' }], acts);
  assert.equal(s[0].state, 'active');
  assert.equal(s[0].used, 3);
  assert.equal(s[0].remaining, 5);
});

test('нова активація закриває стару, залишок згоряє', () => {
  const s = summarizePayments([
    { id: 'a', type_id: 'yoga', sessions_count: 8, paid_on: '2026-12-20', activated_on: '2026-12-20' },
    { id: 'b', type_id: 'yoga', sessions_count: 8, paid_on: '2026-12-29', activated_on: '2026-12-29' },
  ], acts);
  const a = s.find((x) => x.payment.id === 'a'); const b = s.find((x) => x.payment.id === 'b');
  assert.deepEqual([a.state, a.used], ['closed', 2]);
  assert.deepEqual([b.state, b.used, b.remaining], ['active', 1, 7]);
  assert.equal(activePack(s, 'yoga').payment.id, 'b');
  assert.equal(activePack(s, 'stretching'), null);
});

test('використано більше за оплачене: залишок не від\'ємний', () => {
  const s = summarizePayments([{ id: 'a', type_id: 'yoga', sessions_count: 2, paid_on: '2026-12-20', activated_on: '2026-12-20' }], acts);
  assert.equal(s[0].used, 3);
  assert.equal(s[0].remaining, 0);
});

test('групування за групою типів: два типи однієї групи рахуються разом', () => {
  const groupOf = (t) => (t === 'yoga_a' || t === 'yoga_b' ? 'yoga' : t);
  const a = [{ date: '2026-12-21', type_id: 'yoga_a' }, { date: '2026-12-22', type_id: 'yoga_b' }];
  const s = summarizePayments([{ id: 'p', type_id: 'yoga_a', sessions_count: 8, paid_on: '2026-12-20', activated_on: '2026-12-20' }], a, groupOf);
  assert.equal(s[0].used, 2);
  assert.equal(activePack(s, 'yoga').payment.id, 'p');
});
