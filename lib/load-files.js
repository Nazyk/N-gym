// Читання файлів даних у Node (для скрипта перевірки і тестів).
import { readFile } from 'node:fs/promises';

const root = new URL('../data/', import.meta.url);

async function readJson(name) {
  return JSON.parse(await readFile(new URL(name, root), 'utf8'));
}

export async function loadAllFromDisk() {
  const [catalog, profiles, activities] = await Promise.all([
    readJson('catalog.json'),
    readJson('profiles.json'),
    readJson('activities.json'),
  ]);
  return { catalog, profiles, activities };
}
