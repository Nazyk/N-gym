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

export function getCatalog() {
  return fetchJson('data/catalog.json');
}

export async function getProfile(userId = CURRENT_USER_ID) {
  const profiles = await fetchJson('data/profiles.json');
  const profile = profiles.find((p) => p.id === userId);
  if (!profile) throw new Error(`Профіль «${userId}» не знайдено`);
  return profile;
}

export async function getActivities(userId = CURRENT_USER_ID) {
  const all = await fetchJson('data/activities.json');
  return all.filter((a) => a.user_id === userId);
}
