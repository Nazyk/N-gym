// Запуск: npm run build:seed
// Збирає supabase/seed.sql з довідників у data/catalog/, щоб SQL і JSON не розходилися.
import { readFile, writeFile } from 'node:fs/promises';

const catalogDir = new URL('../data/catalog/', import.meta.url);
export const seedPath = new URL('../supabase/seed.sql', import.meta.url);

const q = (s) => `'${String(s).replaceAll("'", "''")}'`;
const b = (v) => (v ? 'true' : 'false');

async function readJson(name) {
  return JSON.parse(await readFile(new URL(name, catalogDir), 'utf8'));
}

export async function buildSeed() {
  const [types, exercises, cardio] = await Promise.all([
    readJson('activity_types.json'),
    readJson('exercises.json'),
    readJson('cardio_kinds.json'),
  ]);

  const values = (rows) =>
    rows
      .map((r) => `  (${r}),`)
      .join('\n')
      .replace(/,$/, '');

  return `-- Стартові довідники N-gym. Файл згенеровано командою \`npm run build:seed\` з data/catalog/*.json.
-- Не редагуй вручну: зміни вносяться в JSON і файл збирається заново.
-- Запускати один раз після schema.sql. Наявні записи не перезаписуються (on conflict do nothing).

insert into public.activity_types (id, name_uk, kind, stats_group, has_distance, is_active) values
${values(types.map((t) => `${q(t.id)}, ${q(t.name_uk)}, ${q(t.kind)}, ${q(t.stats_group)}, ${b(t.has_distance)}, ${b(t.is_active)}`))}
on conflict (id) do nothing;

insert into public.exercises (id, name_uk, muscle_group, is_active) values
${values(exercises.map((e) => `${q(e.id)}, ${q(e.name_uk)}, ${q(e.muscle_group)}, ${b(e.is_active)}`))}
on conflict (id) do nothing;

insert into public.cardio_kinds (id, name_uk, is_active) values
${values(cardio.map((c) => `${q(c.id)}, ${q(c.name_uk)}, ${b(c.is_active)}`))}
on conflict (id) do nothing;
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await writeFile(seedPath, await buildSeed());
  console.log('Записано supabase/seed.sql');
}
