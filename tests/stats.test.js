import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countersForRange,
  currentCounters,
  monthlyHistory,
  sortNewestFirst,
  lastResultForExercise,
  lastResultForCardioKind,
  lastResultForType,
  yearsWithData,
} from '../lib/stats.js';
import { loadAllFromDisk } from '../lib/load-files.js';

const { catalog } = await loadAllFromDisk();

const act = (id, date, type_id, extra = {}) => ({ id, user_id: 'nazar', date, type_id, ...extra });
const strengthWith = (id, date, exercise_id, sets) => act(id, date, 'full_body_chest', { exercises: [{ exercise_id, sets }] });

test('візит = унікальна дата, навіть якщо активностей кілька', () => {
  const list = [
    act('1', '2026-12-14', 'full_body_legs', { exercises: [] }),
    act('2', '2026-12-14', 'sauna'),
    act('3', '2026-12-16', 'cardio', { cardio_kind_id: 'rowing', duration_min: 20 }),
  ];
  const c = countersForRange(list, catalog, '2026-12-14', '2026-12-20');
  assert.equal(c.visits, 2);
  assert.equal(c.groups.strength, 1);
  assert.equal(c.groups.sauna, 1);
  assert.equal(c.groups.cardio, 1);
});

test('три силові типи рахуються в одну групу, йога й стретчинг окремо', () => {
  const list = [
    act('1', '2026-12-14', 'full_body_chest', { exercises: [] }),
    act('2', '2026-12-15', 'full_body_back', { exercises: [] }),
    act('3', '2026-12-16', 'full_body_legs', { exercises: [] }),
    act('4', '2026-12-17', 'yoga', { duration_min: 30 }),
    act('5', '2026-12-18', 'stretching', { duration_min: 15 }),
  ];
  const c = countersForRange(list, catalog, '2026-12-14', '2026-12-20');
  assert.equal(c.groups.strength, 3);
  assert.equal(c.groups.yoga, 1);
  assert.equal(c.groups.stretching, 1);
  assert.equal(c.visits, 5);
});

test('тиждень починається з понеділка: неділя минулого тижня не рахується', () => {
  const list = [
    act('1', '2026-12-13', 'sauna'), // неділя попереднього тижня
    act('2', '2026-12-14', 'sauna'), // понеділок
    act('3', '2026-12-20', 'sauna'), // неділя цього тижня
    act('4', '2026-12-21', 'sauna'), // наступний понеділок
  ];
  const { week, month, year } = currentCounters(list, catalog, '2026-12-19');
  assert.equal(week.visits, 2);
  assert.equal(month.visits, 4);
  assert.equal(year.visits, 4);
});

test('межі місяця й року', () => {
  const list = [
    act('1', '2025-12-31', 'sauna'),
    act('2', '2026-01-01', 'sauna'),
    act('3', '2026-11-30', 'sauna'),
    act('4', '2026-12-01', 'sauna'),
  ];
  const { month, year } = currentCounters(list, catalog, '2026-12-19');
  assert.equal(month.visits, 1);
  assert.equal(year.visits, 3);
});

test('історія по місяцях повертає 12 місяців', () => {
  const list = [act('1', '2026-06-10', 'sauna'), act('2', '2026-06-10', 'yoga', { duration_min: 20 }), act('3', '2026-06-12', 'sauna')];
  const h = monthlyHistory(list, catalog, 2026);
  assert.equal(h.length, 12);
  assert.equal(h[5].visits, 2); // червень
  assert.equal(h[5].groups.sauna, 2);
  assert.equal(h[4].visits, 0);
});

test('останній результат по вправі: тільки найновіший раз', () => {
  const list = [
    strengthWith('a', '2026-12-10', 'barbell_bench_press', [{ reps: 8, weight: 98 }]),
    strengthWith('b', '2026-12-17', 'barbell_bench_press', [
      { reps: 8, weight: 100 },
      { reps: 6, weight: 102 },
    ]),
    strengthWith('c', '2026-12-18', 'lat_pulldown', [{ reps: 10, weight: 60 }]),
  ];
  const r = lastResultForExercise(list, 'barbell_bench_press');
  assert.equal(r.date, '2026-12-17');
  assert.deepEqual(r.sets, [
    { reps: 8, weight: 100 },
    { reps: 6, weight: 102 },
  ]);
  assert.equal(lastResultForExercise(list, 'dumbbell_bench_press'), null);
});

test('останній результат кардіо й плавання', () => {
  const list = [
    act('1', '2026-12-01', 'cardio', { cardio_kind_id: 'elliptical', duration_min: 25 }),
    act('2', '2026-12-10', 'cardio', { cardio_kind_id: 'elliptical', duration_min: 30 }),
    act('3', '2026-12-12', 'swimming', { duration_min: 45 }),
  ];
  assert.equal(lastResultForCardioKind(list, 'elliptical').duration_min, 30);
  assert.equal(lastResultForCardioKind(list, 'rowing'), null);
  assert.equal(lastResultForType(list, 'swimming').duration_min, 45);
});

test('сортування від нових до старих і роки з даними', () => {
  const list = [act('1', '2026-01-01', 'sauna'), act('3', '2026-03-01', 'sauna'), act('2', '2025-05-01', 'sauna')];
  assert.deepEqual(
    sortNewestFirst(list).map((a) => a.id),
    ['3', '1', '2'],
  );
  assert.deepEqual(yearsWithData(list, '2026-12-19'), [2026, 2025]);
});
