// Робота з датами у форматі YYYY-MM-DD без прив'язки до часового поясу комп'ютера.

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidDate(s) {
  if (typeof s !== 'string') return false;
  const m = ISO_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function toUTC(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUTC(dt) {
  return dt.toISOString().slice(0, 10);
}

export function addDays(s, n) {
  const dt = toUTC(s);
  dt.setUTCDate(dt.getUTCDate() + n);
  return fromUTC(dt);
}

// Понеділок тижня, у якому лежить дата
export function mondayOf(s) {
  const dow = toUTC(s).getUTCDay(); // 0 = неділя
  const back = (dow + 6) % 7;
  return addDays(s, -back);
}

export function monthKey(s) {
  return s.slice(0, 7);
}

export function yearOf(s) {
  return Number(s.slice(0, 4));
}

// Сьогоднішня дата в потрібному часовому поясі
export function todayInTz(timeZone = 'Europe/Kyiv', now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return parts; // en-CA дає YYYY-MM-DD
}

const MONTHS_UK = [
  'Січень',
  'Лютий',
  'Березень',
  'Квітень',
  'Травень',
  'Червень',
  'Липень',
  'Серпень',
  'Вересень',
  'Жовтень',
  'Листопад',
  'Грудень',
];
const MONTHS_UK_GEN = [
  'січня',
  'лютого',
  'березня',
  'квітня',
  'травня',
  'червня',
  'липня',
  'серпня',
  'вересня',
  'жовтня',
  'листопада',
  'грудня',
];

export function monthName(monthIndex) {
  return MONTHS_UK[monthIndex];
}

// 2026-12-19 -> «19 грудня 2026»
export function formatDateUk(s) {
  const [y, m, d] = s.split('-').map(Number);
  return `${d} ${MONTHS_UK_GEN[m - 1]} ${y}`;
}
