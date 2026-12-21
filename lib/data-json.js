import { enrichActivities } from './enrich.js';

// Єдине місце, звідки сторінка бере дані.
// Зараз читає JSON-файли. На етапі 2 тіла цих функцій замінимо на запити до Supabase,
// а решта сторінки лишиться без змін.

// Прототип: єдиний користувач. На етапі 2 тут буде користувач, що ввійшов.
export const CURRENT_USER_ID = 'nazar';

async function fetchJson(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Не вдалося завантажити ${path} (${res.status})`);
  return res.json();
}

// Довідники лежать у data/catalog/: типи тренувань, вправи, види кардіо (по файлу на довідник).
export async function getCatalog() {
  const [activity_types, exercises, cardio_kinds] = await Promise.all([
    fetchJson('data/catalog/activity_types.json'),
    fetchJson('data/catalog/exercises.json'),
    fetchJson('data/catalog/cardio_kinds.json'),
  ]);
  return { activity_types, exercises, cardio_kinds };
}

export async function getProfile(userId = CURRENT_USER_ID) {
  const profiles = await fetchJson('data/profiles.json');
  const profile = profiles.find((p) => p.id === userId);
  if (!profile) throw new Error(`Профіль «${userId}» не знайдено`);
  return profile;
}

// Повертає тренування користувача вже з українськими назвами (type_name_uk,
// cardio_kind_name_uk, exercises[].name_uk). У файлі й базі лежать лише ключі.
export async function getActivities(userId = CURRENT_USER_ID, catalog = null) {
  const [all, cat] = await Promise.all([fetchJson('data/activities.json'), catalog ?? getCatalog()]);
  return enrichActivities(
    all.filter((a) => a.user_id === userId),
    cat,
  );
}
