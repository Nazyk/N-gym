// Сторінка N-gym: екрани й перехід між ними. Дані беремо лише через lib/data.js.

import { getCatalog, getProfile, getActivities } from './lib/data.js';
import { STATS_GROUPS, STATS_GROUP_LABELS } from './lib/constants.js';
import { todayInTz, formatDateUk, monthName } from './lib/dates.js';
import {
  currentCounters, monthlyHistory, yearsWithData, sortNewestFirst,
  lastResultForExercise, lastResultForCardioKind, lastResultForType,
} from './lib/stats.js';

const app = document.getElementById('app');
const titleEl = document.getElementById('title');
const backEl = document.getElementById('back');

let state = null; // { catalog, activities, profile, today, typeById, exerciseById, cardioById }

// ---------- допоміжне ----------

// Створює елемент безпечно: текст вставляємо як текст, а не як HTML.
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function daysBetween(from, to) {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

function ago(date) {
  const d = daysBetween(date, state.today);
  if (d === 0) return 'сьогодні';
  if (d === 1) return 'вчора';
  return `${d} ${plural(d, 'день', 'дні', 'днів')} тому`;
}

function formatSet(s) {
  return s.weight != null ? `${s.weight} кг × ${s.reps}` : `${s.reps} ${plural(s.reps, 'повтор', 'повтори', 'повторів')}`;
}

function minutes(n) {
  return `${n} хв`;
}

function meters(n) {
  return `${n} м`;
}

function brief(a) {
  const type = state.typeById.get(a.type_id);
  switch (type.kind) {
    case 'strength': {
      const ex = a.exercises.length;
      const sets = a.exercises.reduce((sum, e) => sum + e.sets.length, 0);
      return `${ex} ${plural(ex, 'вправа', 'вправи', 'вправ')} · ${sets} ${plural(sets, 'підхід', 'підходи', 'підходів')}`;
    }
    case 'cardio':
      return `${a.cardio_kind_name_uk} · ${minutes(a.duration_min)}`;
    case 'timed':
      return a.distance_m != null ? `${minutes(a.duration_min)} · ${meters(a.distance_m)}` : minutes(a.duration_min);
    default:
      return '';
  }
}

function setsList(sets) {
  return h('ol', { class: 'sets' }, sets.map((s, i) => h('li', {}, h('span', { class: 'n' }, `${i + 1}.`), formatSet(s))));
}

function setTitle(text, { back = false } = {}) {
  titleEl.textContent = text;
  document.title = text === 'N-gym' ? 'N-gym' : `${text} · N-gym`;
  backEl.hidden = !back;
}

function setTab(name) {
  for (const a of document.querySelectorAll('.tabs a')) {
    if (a.dataset.tab === name) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

function show(...nodes) {
  app.replaceChildren(...nodes);
  window.scrollTo(0, 0);
}

function groupChips(groups) {
  return h(
    'div',
    { class: 'groups' },
    STATS_GROUPS.filter((g) => groups[g] > 0).map((g) => h('span', { class: 'chip' }, `${STATS_GROUP_LABELS[g]}: `, h('b', {}, groups[g]))),
  );
}

// ---------- екрани ----------

function renderHome() {
  setTitle('N-gym');
  setTab('home');
  const c = currentCounters(state.activities, state.catalog, state.today);

  const counter = (label, data) =>
    h('div', { class: 'counter' },
      h('div', { class: 'label' }, label),
      h('div', { class: 'big' }, data.visits),
      h('div', { class: 'sub' }, plural(data.visits, 'візит', 'візити', 'візитів')));

  const groupsBlock = (label, data) =>
    data.visits > 0 ? h('div', {}, h('div', { class: 'muted' }, label), groupChips(data.groups)) : null;

  const list = sortNewestFirst(state.activities);
  show(
    h('div', { class: 'counters' }, counter('Тиждень', c.week), counter('Місяць', c.month), counter('Рік', c.year)),
    groupsBlock('За тиждень', c.week),
    groupsBlock('За місяць', c.month),
    h('h2', {}, 'Тренування'),
    list.length === 0
      ? h('p', { class: 'muted' }, 'Тренувань поки немає.')
      : h('ul', { class: 'list' }, list.map((a) =>
          h('li', {}, h('a', { href: `#/activity/${encodeURIComponent(a.id)}` },
            h('div', { class: 'row' },
              h('div', { class: 'top' }, h('span', {}, a.type_name_uk), h('span', { class: 'date' }, formatDateUk(a.date))),
              brief(a) ? h('div', { class: 'brief' }, brief(a)) : null,
              a.comment ? h('div', { class: 'brief' }, `«${a.comment}»`) : null))))),
  );
}

function renderActivity(id) {
  const a = state.activities.find((x) => x.id === id);
  setTab('home');
  if (!a) {
    setTitle('Не знайдено', { back: true });
    show(h('p', { class: 'error' }, 'Такого тренування немає.'));
    return;
  }
  const type = state.typeById.get(a.type_id);
  setTitle(a.type_name_uk, { back: true });

  const nodes = [h('p', { class: 'muted' }, `${formatDateUk(a.date)} · ${ago(a.date)}`)];
  if (a.comment) nodes.push(h('div', { class: 'card' }, a.comment));

  if (type.kind === 'strength') {
    for (const ex of a.exercises) {
      nodes.push(h('div', { class: 'card exercise' },
        h('h3', {}, ex.name_uk),
        setsList(ex.sets),
        h('a', { class: 'link', href: `#/last?e=${encodeURIComponent(ex.exercise_id)}` }, 'Останній результат по вправі ›')));
    }
  } else if (type.kind === 'cardio') {
    nodes.push(h('div', { class: 'card' }, h('b', {}, a.cardio_kind_name_uk), ` · ${minutes(a.duration_min)}`));
  } else if (type.kind === 'timed') {
    nodes.push(h('div', { class: 'card' },
      `Тривалість: ${minutes(a.duration_min)}`,
      a.distance_m != null ? h('div', {}, `Дистанція: ${meters(a.distance_m)}`) : null));
  } else {
    nodes.push(h('div', { class: 'card' }, 'Відвідування'));
  }
  show(...nodes);
}

function lastOptions() {
  const exercises = state.catalog.exercises.filter((e) => e.is_active);
  const cardio = state.catalog.cardio_kinds.filter((c) => c.is_active);
  const other = state.catalog.activity_types.filter((t) => t.is_active && t.kind !== 'strength' && t.kind !== 'cardio');
  return { exercises, cardio, other };
}

function renderLast(query) {
  setTitle('Останній раз');
  setTab('last');
  const { exercises, cardio, other } = lastOptions();
  const selected = query.get('e') ? `e:${query.get('e')}` : query.get('c') ? `c:${query.get('c')}` : query.get('t') ? `t:${query.get('t')}` : '';

  const opt = (value, label) => h('option', { value, selected: value === selected }, label);
  const select = h('select', { 'aria-label': 'Вправа або заняття' },
    h('option', { value: '' }, 'Обери вправу чи заняття…'),
    h('optgroup', { label: 'Вправи' }, exercises.map((e) => opt(`e:${e.id}`, e.name_uk))),
    h('optgroup', { label: 'Кардіо' }, cardio.map((c) => opt(`c:${c.id}`, c.name_uk))),
    h('optgroup', { label: 'Інше' }, other.map((t) => opt(`t:${t.id}`, t.name_uk))));
  const result = h('div', {});

  const update = () => {
    const [kind, id] = select.value.split(':');
    result.replaceChildren(...resultNodes(kind, id));
  };
  select.addEventListener('change', () => {
    const [kind, id] = select.value.split(':');
    const param = { e: 'e', c: 'c', t: 't' }[kind];
    history.replaceState(null, '', select.value ? `#/last?${param}=${encodeURIComponent(id)}` : '#/last');
    update();
  });
  show(select, result);
  update();
}

function resultNodes(kind, id) {
  if (!kind) return [h('p', { class: 'muted' }, 'Обери, що саме показати: покажу лише останній раз.')];
  let found = null;
  let name = '';
  if (kind === 'e') {
    name = state.exerciseById.get(id)?.name_uk ?? id;
    found = lastResultForExercise(state.activities, id);
  } else if (kind === 'c') {
    name = state.cardioById.get(id)?.name_uk ?? id;
    found = lastResultForCardioKind(state.activities, id);
  } else {
    name = state.typeById.get(id)?.name_uk ?? id;
    found = lastResultForType(state.activities, id);
  }
  if (!found) return [h('p', { class: 'muted' }, `«${name}»: записів ще немає.`)];

  const body = kind === 'e'
    ? setsList(found.sets)
    : found.duration_min != null
      ? h('p', {}, `Тривалість: ${minutes(found.duration_min)}`, found.activity.distance_m != null ? h('br') : null,
          found.activity.distance_m != null ? `Дистанція: ${meters(found.activity.distance_m)}` : null)
      : h('p', {}, 'Відвідування');
  return [
    h('div', { class: 'card' },
      h('h3', {}, name),
      h('p', { class: 'muted' }, `${formatDateUk(found.date)} · ${ago(found.date)}`),
      body,
      h('a', { class: 'link', href: `#/activity/${encodeURIComponent(found.activity.id)}` }, 'Відкрити тренування ›')),
  ];
}

function renderHistory(query) {
  setTitle('Історія по місяцях');
  setTab('history');
  const years = yearsWithData(state.activities, state.today);
  const year = years.includes(Number(query.get('y'))) ? Number(query.get('y')) : years[0];

  const select = h('select', { 'aria-label': 'Рік' }, years.map((y) => h('option', { value: y, selected: y === year }, String(y))));
  select.addEventListener('change', () => {
    location.hash = `#/history?y=${select.value}`;
  });

  const rows = monthlyHistory(state.activities, state.catalog, year);
  const total = rows.reduce((s, r) => s + r.visits, 0);
  const table = h('table', {},
    h('thead', {}, h('tr', {}, h('th', {}, 'Місяць'), h('th', {}, 'Візити'), STATS_GROUPS.map((g) => h('th', {}, STATS_GROUP_LABELS[g])))),
    h('tbody', {}, rows.map((r) =>
      h('tr', {}, h('td', {}, monthName(r.month)), h('td', { class: r.visits ? '' : 'zero' }, r.visits),
        STATS_GROUPS.map((g) => h('td', { class: r.groups[g] ? '' : 'zero' }, r.groups[g]))))));
  show(select, h('div', { class: 'table-wrap' }, table), h('p', { class: 'muted' }, `Усього візитів за ${year}: ${total}`));
}

// ---------- маршрути ----------

function route() {
  if (!state) return;
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  const query = new URLSearchParams(qs);
  const parts = path.split('/').filter(Boolean);

  if (parts[0] === 'activity' && parts[1]) renderActivity(decodeURIComponent(parts[1]));
  else if (parts[0] === 'last') renderLast(query);
  else if (parts[0] === 'history') renderHistory(query);
  else renderHome();
}

async function start() {
  try {
    const catalog = await getCatalog();
    const [profile, activities] = await Promise.all([getProfile(), getActivities(undefined, catalog)]);
    state = {
      catalog,
      profile,
      activities,
      today: todayInTz(profile.timezone),
      typeById: new Map(catalog.activity_types.map((t) => [t.id, t])),
      exerciseById: new Map(catalog.exercises.map((e) => [e.id, e])),
      cardioById: new Map(catalog.cardio_kinds.map((c) => [c.id, c])),
    };
    route();
  } catch (err) {
    console.error(err);
    show(h('p', { class: 'error' }, `Не вдалося завантажити дані: ${err.message}`));
  }
}

window.addEventListener('hashchange', route);
start();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker не запустився', err));
}
