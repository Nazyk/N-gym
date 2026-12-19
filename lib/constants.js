// Усі фіксовані списки живуть тут, а не розкидані по коду.

// Що вводимо для типу тренування
export const KINDS = ['strength', 'cardio', 'timed', 'visit'];

// Групи для лічильників (порядок = порядок на сторінці)
export const STATS_GROUPS = ['strength', 'cardio', 'swimming', 'sauna', 'yoga', 'stretching'];

export const STATS_GROUP_LABELS = {
  strength: 'Силові',
  cardio: 'Кардіо',
  swimming: 'Плавання',
  sauna: 'Сауна',
  yoga: 'Йога',
  stretching: 'Стретчинг',
};

export const MUSCLE_GROUPS = ['груди', 'спина', 'ноги', 'плечі', 'біцепс', 'тріцепс'];

export const SEX_VALUES = ['male', 'female', 'other'];
export const ROLES = ['user', 'admin'];

export const LIMITS = {
  commentMax: 255,
  repsMin: 1,
  repsMax: 200,
  weightMin: 1,
  weightMax: 500,
  durationMin: 1,
  durationMax: 1440,
  distanceMin: 1,
  distanceMax: 50000, // метри
};

export const DEFAULT_TIMEZONE = 'Europe/Kyiv';
