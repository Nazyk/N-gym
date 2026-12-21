import test from 'node:test';
import assert from 'node:assert/strict';
import { validateActivities, validateCatalog, validateAll } from '../lib/validate.js';
import { loadAllFromDisk } from '../lib/load-files.js';

const data = await loadAllFromDisk();
const { catalog, profiles } = data;
const TODAY = '2026-12-19';
const ID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const strength = () => ({
  id: ID(1),
  user_id: 'nazar',
  date: '2026-12-18',
  type_id: 'full_body_chest',
  exercises: [{ exercise_id: 'barbell_bench_press', sets: [{ reps: 8, weight: 100 }] }],
});
const check = (a) => validateActivities([a], catalog, profiles, TODAY);

test('справжні тестові дані проходять перевірку', () => {
  assert.deepEqual(validateAll(data, TODAY), []);
});

test('коректне силове тренування без ваги (підтягування) проходить', () => {
  const a = strength();
  a.exercises[0].sets = [{ reps: 10 }];
  assert.deepEqual(check(a), []);
});

test('неіснуюча й майбутня дата', () => {
  assert.match(check({ ...strength(), date: '2026-02-30' })[0], /некоректна дата/);
  assert.match(check({ ...strength(), date: '2027-01-01' })[0], /з майбутнього/);
});

test('невідомий тип і невідома вправа', () => {
  assert.match(check({ ...strength(), type_id: 'zumba' })[0], /невідомий тип/);
  const a = strength();
  a.exercises[0].exercise_id = 'my_free_text';
  assert.match(check(a)[0], /невідома вправа/);
});

test('повтори й вага: тільки цілі числа в межах', () => {
  for (const bad of [
    { reps: 0 },
    { reps: 8.5 },
    { reps: 201 },
    { reps: 8, weight: 0 },
    { reps: 8, weight: 22.5 },
    { reps: 8, weight: 501 },
  ]) {
    const a = strength();
    a.exercises[0].sets = [bad];
    assert.equal(check(a).length, 1, JSON.stringify(bad));
  }
});

test('силове без вправ або без підходів', () => {
  const a = strength();
  a.exercises = [];
  assert.match(check(a)[0], /хоча б одну вправу/);
  const b = strength();
  b.exercises[0].sets = [];
  assert.match(check(b)[0], /хоча б один підхід/);
});

test('кардіо потребує вид і тривалість', () => {
  const ok = { id: ID(2), user_id: 'nazar', date: '2026-12-18', type_id: 'cardio', cardio_kind_id: 'elliptical', duration_min: 30 };
  assert.deepEqual(check(ok), []);
  assert.equal(check({ ...ok, duration_min: undefined }).length, 1);
  assert.equal(check({ ...ok, cardio_kind_id: undefined }).length, 1);
  assert.match(check({ ...ok, cardio_kind_id: 'running_in_place' })[0], /невідомий cardio_kind_id/);
});

test('timed потребує тривалість і забороняє вид кардіо', () => {
  const ok = { id: ID(3), user_id: 'nazar', date: '2026-12-18', type_id: 'yoga', duration_min: 40 };
  assert.deepEqual(check(ok), []);
  assert.equal(check({ ...ok, duration_min: undefined }).length, 1);
  assert.equal(check({ ...ok, cardio_kind_id: 'rowing' }).length, 1);
});

test('дистанція в метрах: лише для плавання, ціле число', () => {
  const swim = { id: ID(5), user_id: 'nazar', date: '2026-12-18', type_id: 'swimming', duration_min: 45, distance_m: 1000 };
  assert.deepEqual(check(swim), []);
  assert.deepEqual(check({ ...swim, distance_m: undefined }), []); // дистанція необов'язкова
  assert.equal(check({ ...swim, duration_min: undefined }).length, 1); // тривалість обов'язкова
  assert.equal(check({ ...swim, distance_m: 12.5 }).length, 1);
  assert.equal(check({ ...swim, distance_m: 0 }).length, 1);
  assert.match(check({ ...swim, type_id: 'yoga' })[0], /distance_m/);
});

test('сауна — лише факт', () => {
  const ok = { id: ID(4), user_id: 'nazar', date: '2026-12-18', type_id: 'sauna' };
  assert.deepEqual(check(ok), []);
  assert.equal(check({ ...ok, duration_min: 20 }).length, 1);
});

test('коментар довший за 255 символів', () => {
  assert.match(check({ ...strength(), comment: 'а'.repeat(256) })[0], /довший/);
  assert.deepEqual(check({ ...strength(), comment: 'а'.repeat(255) }), []);
});

test('id має бути UUID', () => {
  assert.match(check({ ...strength(), id: '2026-12-18-1' })[0], /UUID/);
});

test('повторюваний id і чужий користувач', () => {
  const errs = validateActivities([strength(), strength()], catalog, profiles, TODAY);
  assert.ok(errs.some((e) => /повторюється/.test(e)));
  assert.match(check({ ...strength(), user_id: 'stranger' })[0], /невідомий user_id/);
});

test('каталог: невідомий kind і дубль id', () => {
  const bad = structuredClone(catalog);
  bad.activity_types[0].kind = 'magic';
  bad.exercises.push({ ...bad.exercises[0] });
  const errs = validateCatalog(bad);
  assert.ok(errs.some((e) => /kind/.test(e)));
  assert.ok(errs.some((e) => /повторюється/.test(e)));
});
