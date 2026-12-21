import test from 'node:test';
import assert from 'node:assert/strict';
import { enrichActivities } from '../lib/enrich.js';
import { loadAllFromDisk } from '../lib/load-files.js';

const { catalog } = await loadAllFromDisk();

test('підставляє українські назви типу, вправи і виду кардіо', () => {
  const list = [
    {
      id: '1',
      user_id: 'nazar',
      date: '2026-12-18',
      type_id: 'full_body_back',
      exercises: [{ exercise_id: 'dumbbell_biceps_curl', sets: [{ reps: 10, weight: 12 }] }],
    },
    { id: '2', user_id: 'nazar', date: '2026-12-19', type_id: 'cardio', cardio_kind_id: 'elliptical', duration_min: 30 },
    { id: '3', user_id: 'nazar', date: '2026-12-19', type_id: 'sauna' },
  ];
  const [a, b, c] = enrichActivities(list, catalog);
  assert.equal(a.type_name_uk, 'Full body: спина');
  assert.equal(a.exercises[0].name_uk, 'Згинання рук з гантелями на біцепс');
  assert.equal(a.exercises[0].exercise_id, 'dumbbell_biceps_curl'); // ключ залишається
  assert.equal(b.cardio_kind_name_uk, 'Орбітрек');
  assert.equal(c.type_name_uk, 'Сауна');
  assert.equal('exercises' in c, false);
});

test('не змінює вихідні дані', () => {
  const list = [{ id: '1', user_id: 'nazar', date: '2026-12-19', type_id: 'sauna' }];
  enrichActivities(list, catalog);
  assert.equal('type_name_uk' in list[0], false);
});
