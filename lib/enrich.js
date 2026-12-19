// Підставляє українські назви з довідників у тренування.
// У файлі даних (і в базі) зберігаються лише ключі; назви додаємо тут, коли віддаємо дані сторінці.

export function enrichActivities(activities, catalog) {
  const types = new Map(catalog.activity_types.map((t) => [t.id, t.name_uk]));
  const exercises = new Map(catalog.exercises.map((e) => [e.id, e.name_uk]));
  const cardio = new Map(catalog.cardio_kinds.map((c) => [c.id, c.name_uk]));

  return activities.map((a) => ({
    ...a,
    type_name_uk: types.get(a.type_id) ?? a.type_id,
    ...(a.cardio_kind_id ? { cardio_kind_name_uk: cardio.get(a.cardio_kind_id) ?? a.cardio_kind_id } : {}),
    ...(a.exercises
      ? {
          exercises: a.exercises.map((e) => ({
            ...e,
            name_uk: exercises.get(e.exercise_id) ?? e.exercise_id,
          })),
        }
      : {}),
  }));
}
