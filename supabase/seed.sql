-- Стартові довідники N-gym. Файл згенеровано командою `npm run build:seed` з data/catalog/*.json.
-- Не редагуй вручну: зміни вносяться в JSON і файл збирається заново.
-- Запускати один раз після schema.sql. Наявні записи не перезаписуються (on conflict do nothing).

insert into public.activity_types (id, name_uk, kind, stats_group, has_distance, is_active) values
  ('full_body_chest', 'Full body: груди', 'strength', 'strength', false, true),
  ('full_body_back', 'Full body: спина', 'strength', 'strength', false, true),
  ('full_body_legs', 'Full body: ноги', 'strength', 'strength', false, true),
  ('cardio', 'Кардіо', 'cardio', 'cardio', false, true),
  ('swimming', 'Плавання', 'timed', 'swimming', true, true),
  ('sauna', 'Сауна', 'visit', 'sauna', false, true),
  ('yoga', 'Йога', 'timed', 'yoga', false, true),
  ('stretching', 'Стретчинг', 'timed', 'stretching', false, true)
on conflict (id) do nothing;

insert into public.exercises (id, name_uk, muscle_group, is_active) values
  ('lat_pulldown', 'Тяга вертикального блоку до грудей', 'спина', true),
  ('seated_cable_row', 'Тяга горизонтального блоку до грудей', 'спина', true),
  ('incline_machine_press', 'Жим у тренажері під кутом', 'груди', true),
  ('barbell_upright_row', 'Тяга штанги до підборіддя', 'плечі', true),
  ('dumbbell_biceps_curl', 'Згинання рук з гантелями на біцепс', 'біцепс', true),
  ('triceps_rope_pushdown', 'Розгинання рук на блоці з канатом', 'тріцепс', true),
  ('barbell_bench_press', 'Жим штанги лежачи', 'груди', true),
  ('dumbbell_bench_press', 'Жим гантелей лежачи', 'груди', true),
  ('barbell_overhead_press', 'Жим штанги стоячи', 'плечі', true),
  ('dumbbell_overhead_press', 'Жим гантелей стоячи', 'плечі', true),
  ('chest_press_machine', 'Жим лежачи в тренажері', 'груди', true),
  ('lever_pulldown_machine', 'Тяга зверху у важільному тренажері', 'спина', true)
on conflict (id) do nothing;

insert into public.cardio_kinds (id, name_uk, is_active) values
  ('elliptical', 'Орбітрек', true),
  ('treadmill', 'Бігова доріжка', true),
  ('stationary_bike', 'Велотренажер', true),
  ('rowing', 'Гребля', true)
on conflict (id) do nothing;
