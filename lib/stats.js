// Усі підрахунки: лічильники, історія по місяцях, останній результат.
// Працюють з масивом активностей одного користувача і не залежать від джерела даних.

import { STATS_GROUPS } from './constants.js';
import { addDays, mondayOf, monthKey, yearOf } from './dates.js';

function groupOfType(catalog) {
  return new Map(catalog.activity_types.map((t) => [t.id, t.stats_group]));
}

function emptyGroups() {
  return Object.fromEntries(STATS_GROUPS.map((g) => [g, 0]));
}

// Лічильники за довільний відрізок [from, to] (включно)
export function countersForRange(activities, catalog, from, to) {
  const groups = groupOfType(catalog);
  const dates = new Set();
  const byGroup = emptyGroups();
  for (const a of activities) {
    if (a.date < from || a.date > to) continue;
    dates.add(a.date);
    const g = groups.get(a.type_id);
    if (g) byGroup[g] += 1;
  }
  return { visits: dates.size, groups: byGroup };
}

// Поточні тиждень (з понеділка), місяць і рік
export function currentCounters(activities, catalog, today) {
  const weekFrom = mondayOf(today);
  const weekTo = addDays(weekFrom, 6);
  const monthFrom = `${monthKey(today)}-01`;
  const monthTo = `${monthKey(today)}-31`; // порівняння рядків, тож 31 безпечне
  const yearFrom = `${yearOf(today)}-01-01`;
  const yearTo = `${yearOf(today)}-12-31`;
  return {
    week: countersForRange(activities, catalog, weekFrom, weekTo),
    month: countersForRange(activities, catalog, monthFrom, monthTo),
    year: countersForRange(activities, catalog, yearFrom, yearTo),
  };
}

// 12 місяців вибраного року
export function monthlyHistory(activities, catalog, year) {
  return Array.from({ length: 12 }, (_, i) => {
    const mm = String(i + 1).padStart(2, '0');
    const c = countersForRange(activities, catalog, `${year}-${mm}-01`, `${year}-${mm}-31`);
    return { month: i, visits: c.visits, groups: c.groups };
  });
}

export function yearsWithData(activities, today) {
  const years = new Set(activities.map((a) => yearOf(a.date)));
  years.add(yearOf(today));
  return [...years].sort((a, b) => b - a);
}

// Від нових до старих (за датою, потім за id)
export function sortNewestFirst(activities) {
  return [...activities].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.id < b.id ? 1 : -1;
  });
}

// Останній раз, коли робили вправу: { date, activity, sets }
export function lastResultForExercise(activities, exerciseId) {
  for (const a of sortNewestFirst(activities)) {
    const matches = (a.exercises ?? []).filter((e) => e.exercise_id === exerciseId);
    if (matches.length) {
      return { date: a.date, activity: a, sets: matches.flatMap((e) => e.sets) };
    }
  }
  return null;
}

// Останній раз, коли був цей вид кардіо: { date, activity, duration_min }
export function lastResultForCardioKind(activities, cardioKindId) {
  const a = sortNewestFirst(activities).find((x) => x.cardio_kind_id === cardioKindId);
  return a ? { date: a.date, activity: a, duration_min: a.duration_min } : null;
}

// Останній раз для типу (плавання, йога, стретчинг, сауна)
export function lastResultForType(activities, typeId) {
  const a = sortNewestFirst(activities).find((x) => x.type_id === typeId);
  return a ? { date: a.date, activity: a, duration_min: a.duration_min ?? null } : null;
}
