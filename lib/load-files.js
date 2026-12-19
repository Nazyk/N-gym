// Читання файлів даних у Node (для скрипта перевірки і тестів).
import { readFile } from 'node:fs/promises';

const root = new URL('../data/', import.meta.url);

async function readJson(name) {
  return JSON.parse(await readFile(new URL(name, root), 'utf8'));
}

export async function loadAllFromDisk() {
  const [activity_types, exercises, cardio_kinds, profiles, activities] = await Promise.all([
    readJson('catalog/activity_types.json'),
    readJson('catalog/exercises.json'),
    readJson('catalog/cardio_kinds.json'),
    readJson('profiles.json'),
    readJson('activities.json'),
  ]);
  return { catalog: { activity_types, exercises, cardio_kinds }, profiles, activities };
}
