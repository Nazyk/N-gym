// Перевірка даних за правилами з docs/architecture.md.
// Повертає масив текстів помилок; порожній масив = усе гаразд.

import {
  KINDS, STATS_GROUPS, MUSCLE_GROUPS, SEX_VALUES, ROLES, LIMITS,
} from './constants.js';
import { isValidDate } from './dates.js';

const ID_RE = /^[a-z0-9_]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const isInt = (v) => Number.isInteger(v);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function checkUniqueIds(list, where, errors) {
  const seen = new Set();
  for (const item of list) {
    if (seen.has(item.id)) errors.push(`${where}: id «${item.id}» повторюється`);
    seen.add(item.id);
  }
}

export function validateCatalog(catalog) {
  const errors = [];
  if (!isObj(catalog)) return ['catalog: має бути об\'єктом'];

  for (const key of ['activity_types', 'exercises', 'cardio_kinds']) {
    if (!Array.isArray(catalog[key])) errors.push(`catalog.${key}: має бути списком`);
  }
  if (errors.length) return errors;

  catalog.activity_types.forEach((t, i) => {
    const w = `activity_types[${i}] (${t.id})`;
    if (!ID_RE.test(t.id ?? '')) errors.push(`${w}: некоректний id`);
    if (!t.name_uk) errors.push(`${w}: немає name_uk`);
    if (!KINDS.includes(t.kind)) errors.push(`${w}: kind має бути одним з ${KINDS.join(', ')}`);
    if (!STATS_GROUPS.includes(t.stats_group)) errors.push(`${w}: невідомий stats_group «${t.stats_group}»`);
    if (typeof t.has_distance !== 'boolean') errors.push(`${w}: has_distance має бути true або false`);
    if (typeof t.is_active !== 'boolean') errors.push(`${w}: is_active має бути true або false`);
  });
  checkUniqueIds(catalog.activity_types, 'activity_types', errors);

  catalog.exercises.forEach((e, i) => {
    const w = `exercises[${i}] (${e.id})`;
    if (!ID_RE.test(e.id ?? '')) errors.push(`${w}: некоректний id`);
    if (!e.name_uk) errors.push(`${w}: немає name_uk`);
    if (!MUSCLE_GROUPS.includes(e.muscle_group)) errors.push(`${w}: невідома група м'язів «${e.muscle_group}»`);
    if (typeof e.is_active !== 'boolean') errors.push(`${w}: is_active має бути true або false`);
  });
  checkUniqueIds(catalog.exercises, 'exercises', errors);

  catalog.cardio_kinds.forEach((c, i) => {
    const w = `cardio_kinds[${i}] (${c.id})`;
    if (!ID_RE.test(c.id ?? '')) errors.push(`${w}: некоректний id`);
    if (!c.name_uk) errors.push(`${w}: немає name_uk`);
    if (typeof c.is_active !== 'boolean') errors.push(`${w}: is_active має бути true або false`);
  });
  checkUniqueIds(catalog.cardio_kinds, 'cardio_kinds', errors);

  return errors;
}

export function validateProfiles(profiles) {
  const errors = [];
  if (!Array.isArray(profiles)) return ['profiles: має бути списком'];
  profiles.forEach((p, i) => {
    const w = `profiles[${i}] (${p.id})`;
    if (!p.id) errors.push(`${w}: немає id`);
    if (!p.display_name) errors.push(`${w}: немає display_name`);
    if (!ROLES.includes(p.role)) errors.push(`${w}: role має бути user або admin`);
    if (!p.timezone) errors.push(`${w}: немає timezone`);
    if (p.sex != null && !SEX_VALUES.includes(p.sex)) errors.push(`${w}: sex має бути ${SEX_VALUES.join(', ')}`);
    if (p.birth_date != null && !isValidDate(p.birth_date)) errors.push(`${w}: некоректна birth_date`);
    if (p.height_cm != null && !(isInt(p.height_cm) && p.height_cm > 0 && p.height_cm < 300)) {
      errors.push(`${w}: height_cm має бути цілим числом`);
    }
  });
  checkUniqueIds(profiles, 'profiles', errors);
  return errors;
}

// today — рядок YYYY-MM-DD; дати з майбутнього заборонені
export function validateActivities(activities, catalog, profiles, today) {
  const errors = [];
  if (!Array.isArray(activities)) return ['activities: має бути списком'];

  const types = new Map(catalog.activity_types.map((t) => [t.id, t]));
  const exercises = new Set(catalog.exercises.map((e) => e.id));
  const cardioKinds = new Set(catalog.cardio_kinds.map((c) => c.id));
  const users = new Set(profiles.map((p) => p.id));

  activities.forEach((a, i) => {
    const w = `activities[${i}] (${a.id})`;
    if (!UUID_RE.test(a.id ?? '')) errors.push(`${w}: id має бути UUID`);
    if (!users.has(a.user_id)) errors.push(`${w}: невідомий user_id «${a.user_id}»`);

    if (!isValidDate(a.date)) errors.push(`${w}: некоректна дата «${a.date}»`);
    else if (today && a.date > today) errors.push(`${w}: дата з майбутнього «${a.date}»`);

    if (a.comment != null) {
      if (typeof a.comment !== 'string') errors.push(`${w}: comment має бути текстом`);
      else if (a.comment.length > LIMITS.commentMax) errors.push(`${w}: comment довший за ${LIMITS.commentMax} символів`);
    }

    const type = types.get(a.type_id);
    if (!type) {
      errors.push(`${w}: невідомий тип «${a.type_id}»`);
      return;
    }

    const hasDuration = a.duration_min != null;
    const hasKind = a.cardio_kind_id != null;
    const hasExercises = a.exercises != null && !(Array.isArray(a.exercises) && a.exercises.length === 0 && type.kind !== 'strength');

    if (hasDuration && !(isInt(a.duration_min) && a.duration_min >= LIMITS.durationMin && a.duration_min <= LIMITS.durationMax)) {
      errors.push(`${w}: duration_min має бути цілим числом від ${LIMITS.durationMin} до ${LIMITS.durationMax}`);
    }
    if (a.distance_m != null) {
      if (!type.has_distance) {
        errors.push(`${w}: для цього типу не можна вказувати distance_m`);
      } else if (!(isInt(a.distance_m) && a.distance_m >= LIMITS.distanceMin && a.distance_m <= LIMITS.distanceMax)) {
        errors.push(`${w}: distance_m має бути цілим числом метрів від ${LIMITS.distanceMin} до ${LIMITS.distanceMax}`);
      }
    }
    if (hasKind && !cardioKinds.has(a.cardio_kind_id)) {
      errors.push(`${w}: невідомий cardio_kind_id «${a.cardio_kind_id}»`);
    }

    switch (type.kind) {
      case 'strength':
        if (hasDuration) errors.push(`${w}: у силового тренування не може бути duration_min`);
        if (hasKind) errors.push(`${w}: у силового тренування не може бути cardio_kind_id`);
        if (!Array.isArray(a.exercises) || a.exercises.length === 0) {
          errors.push(`${w}: силове тренування має містити хоча б одну вправу`);
        } else {
          validateExercises(a.exercises, w, exercises, errors);
        }
        break;
      case 'cardio':
        if (!hasDuration) errors.push(`${w}: для кардіо потрібен duration_min`);
        if (!hasKind) errors.push(`${w}: для кардіо потрібен cardio_kind_id`);
        if (hasExercises) errors.push(`${w}: у кардіо не може бути вправ`);
        break;
      case 'timed':
        if (!hasDuration) errors.push(`${w}: для цього типу потрібен duration_min`);
        if (hasKind) errors.push(`${w}: тут не може бути cardio_kind_id`);
        if (hasExercises) errors.push(`${w}: тут не може бути вправ`);
        break;
      case 'visit':
        if (hasDuration || hasKind || hasExercises) {
          errors.push(`${w}: для цього типу нічого, крім дати й коментаря, вводити не можна`);
        }
        break;
      default:
        break;
    }
  });

  checkUniqueIds(activities, 'activities', errors);
  return errors;
}

function validateExercises(list, w, exerciseIds, errors) {
  list.forEach((ex, j) => {
    const ew = `${w}, вправа #${j + 1}`;
    if (!exerciseIds.has(ex.exercise_id)) errors.push(`${ew}: невідома вправа «${ex.exercise_id}»`);
    if (!Array.isArray(ex.sets) || ex.sets.length === 0) {
      errors.push(`${ew}: потрібен хоча б один підхід`);
      return;
    }
    ex.sets.forEach((s, k) => {
      const sw = `${ew}, підхід #${k + 1}`;
      if (!(isInt(s.reps) && s.reps >= LIMITS.repsMin && s.reps <= LIMITS.repsMax)) {
        errors.push(`${sw}: reps має бути цілим числом від ${LIMITS.repsMin} до ${LIMITS.repsMax}`);
      }
      if (s.weight != null && !(isInt(s.weight) && s.weight >= LIMITS.weightMin && s.weight <= LIMITS.weightMax)) {
        errors.push(`${sw}: weight має бути цілим числом кг від ${LIMITS.weightMin} до ${LIMITS.weightMax}`);
      }
    });
  });
}

export function validateAll({ catalog, profiles, activities }, today) {
  const errors = [...validateCatalog(catalog)];
  if (errors.length) return errors; // без каталогу решту перевіряти марно
  errors.push(...validateProfiles(profiles));
  errors.push(...validateActivities(activities, catalog, profiles, today));
  return errors;
}
