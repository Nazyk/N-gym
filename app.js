// N-Gym: екрани й перехід між ними. Дані беремо лише через lib/data.js.
// З налаштованим Supabase (config.js) зміни зберігаються в базі після входу.
// Без нього це демо: зміни живуть лише в пам'яті сторінки.

import {
  USE_SUPABASE,
  getCatalog,
  getProfile,
  getActivities,
  getSession,
  signIn,
  signInWithGoogle,
  signOut,
  saveActivity,
  deleteActivity,
  getPayments,
  savePayment,
  activatePayment,
  deletePayment,
} from './lib/data.js';
import { summarizePayments, activePack, validatePaymentFields } from './lib/payments.js';
import { STATS_GROUPS, STATS_GROUP_LABELS, LIMITS } from './lib/constants.js';
import { todayInTz } from './lib/dates.js';
import { lastResultForExercise } from './lib/stats.js';

const app = document.getElementById('app');

const MONTHS = [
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
const MONTHS_GEN = [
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
const WD = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const WD_MON = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
const PERIODS = [
  ['week', 'Тиждень'],
  ['month', 'Місяць'],
  ['quarter', '3 міс'],
  ['year', 'Рік'],
];
const ICON_EDIT =
  '<svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>';
const ICON_SUN =
  '<svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
const ICON_MOON =
  '<svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
// Єдиний текст для функцій, яких ще немає (реєстрація, English, світла тема)
const SOON = 'Ця функція зʼявиться пізніше';
const SAVE_NOTE = USE_SUPABASE ? '' : 'Поки без бази: зміни зберігаються лише на цій сторінці і зникнуть після оновлення.';
const noteHtml = () => (SAVE_NOTE ? `<div class="note">${SAVE_NOTE}</div>` : '');
// Доступність: допоміжні шматки розмітки
const sr = (t) => `<span class="sr">${t}</span>`; // текст лише для екранного диктора
const REQ = '<span class="req" aria-hidden="true">*</span>';
const errInner = (msg) => (msg ? `${sr('Помилка: ')}${esc(msg)}` : '');
const errHtml = (id, msg) => (msg ? `<div class="errm" id="${id}">${errInner(msg)}</div>` : '');
const invAttr = (id, msg) => (msg ? ` aria-invalid="true" aria-describedby="${id}"` : '');
const fld = (id, label, o = {}) =>
  `<label class="lb" for="${id}"${o.style ? ` style="${o.style}"` : ''}>${label}${o.req ? ` ${REQ}` : ''}${o.hint ? ` <span class="m">${o.hint}</span>` : ''}</label>`;
const TITLES = {
  home: 'Головна',
  history: 'Історія',
  payments: 'Оплати',
  addpay: 'Оплата',
  paydetail: 'Оплата',
  paysuccess: 'Оплату додано',
  add: 'Тренування',
  success: 'Тренування додано',
  workout: 'Тренування',
  exform: 'Вправа',
  account: 'Акаунт',
};
const confirmBox = (msg, noAct, yesAct, yesLabel, busy) =>
  `<div class="confirm" role="alertdialog" aria-label="Підтвердження" aria-describedby="cf-msg" style="margin-top:20px"><div id="cf-msg">${msg}</div><div class="b"><button data-act="${noAct}" data-autofocus${busy ? ' disabled' : ''}>Ні</button><button class="yes" data-act="${yesAct}"${busy ? ' disabled' : ''}>${yesLabel}</button></div></div>`;
const SAVED = USE_SUPABASE ? 'Збережено' : 'Збережено на цій сторінці';

let catalog;
let data = []; // активності користувача у форматі lib/data.js
let payments = []; // оплати пакетів занять: { id, type_id, paid_on, sessions_count, amount, note, activated_on }
let TODAY;
let types = new Map();

const S = {
  route: { name: 'home' },
  back: 'home',
  period: 'year',
  group: '',
  accBack: 'home',
  weekOff: 0,
  hist: { day: '', group: '', y: 0, m: 0 },
  draft: null,
  exf: null,
  editCm: false,
  confirmDel: false,
  confirmLoss: false,
};

// ---------- допоміжне ----------
const p2 = (n) => (n < 10 ? '0' : '') + n;
const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const parse = (s) => {
  const a = s.split('-');
  return new Date(+a[0], +a[1] - 1, +a[2]);
};
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const typeOf = (id) => types.get(id);
const kindOf = (a) => typeOf(a.type_id).kind;
const groupOf = (a) => typeOf(a.type_id).stats_group;
const fmtLong = (s) => {
  const d = parse(s);
  return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`;
};
const byId = (id) => data.find((w) => w.id === id);
const uid = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 3) | 8).toString(16);
      });
const cardioName = (id) => catalog.cardio_kinds.find((c) => c.id === id)?.name_uk ?? '';
const exName = (id) => catalog.exercises.find((e) => e.id === id)?.name_uk ?? id;
const sortData = () => data.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1));
// Силове тренування без жодної вправи не рахується в статистиці
const counted = (w) => kindOf(w) !== 'strength' || (w.exercises ?? []).length > 0;
const inGroup = (w, g) => !g || groupOf(w) === g;

function go(name, extra) {
  const prev = S.route.name;
  if (name === 'workout' && (prev === 'home' || prev === 'history')) S.back = prev;
  S.route = { name, ...(extra || {}) };
  S.editCm = false;
  S.confirmDel = false;
  S.confirmLoss = false;
  S.payError = null;
  S.focusHead = !S.noHead;
  S.noHead = false;
  render();
  window.scrollTo(0, 0);
}
// Повідомлення для екранного диктора: текст зникає з дерева доступності після показу, щоб старі статуси не лишались.
function toast(t) {
  const el = document.getElementById('toast');
  clearTimeout(toast.t);
  clearTimeout(toast.c);
  clearTimeout(toast.s);
  el.textContent = '';
  el.className = 'show';
  toast.s = setTimeout(() => {
    el.textContent = t;
  }, 40);
  toast.t = setTimeout(() => {
    el.className = '';
    toast.c = setTimeout(() => {
      el.textContent = '';
    }, 300);
  }, 2200);
}
function announce(t) {
  const el = document.getElementById('live');
  if (!el) return;
  clearTimeout(announce.t);
  el.textContent = '';
  setTimeout(() => {
    el.textContent = t;
  }, 40);
  announce.t = setTimeout(() => {
    el.textContent = '';
  }, 3000);
}

function periodStart(p) {
  const n = new Date();
  if (p === 'week') {
    const k = (n.getDay() + 6) % 7;
    return iso(new Date(n.getFullYear(), n.getMonth(), n.getDate() - k));
  }
  if (p === 'month') return iso(new Date(n.getFullYear(), n.getMonth(), 1));
  if (p === 'quarter') return iso(new Date(n.getFullYear(), n.getMonth() - 2, 1));
  return iso(new Date(n.getFullYear(), 0, 1));
}
function summary(w) {
  const k = kindOf(w);
  if (k === 'strength') return w.exercises.length ? `${w.exercises.length} вправ` : 'без вправ, не враховано';
  if (k === 'cardio')
    return `${w.cardio_kind_id ? `${cardioName(w.cardio_kind_id)} · ` : ''}${w.duration_min ? `${w.duration_min} хв` : ''}`;
  if (k === 'timed') return `${w.duration_min ? `${w.duration_min} хв` : ''}${w.distance_m != null ? ` · ${w.distance_m} м` : ''}`;
  return 'візит';
}

// ---------- екрани ----------
function header(tab) {
  const tabs = [
    ['home', 'Головна'],
    ['history', 'Історія'],
    ['payments', 'Оплати'],
  ];
  return `<div class="top"><h1>N-Gym</h1><button class="av" data-act="account" aria-label="Акаунт">${esc((S.profile?.display_name || 'Н').slice(0, 1))}</button></div>
    <nav class="tabs" aria-label="Розділи">${tabs.map((t) => `<button class="${t[0] === tab ? 'on' : ''}" data-act="tab" data-v="${t[0]}"${t[0] === tab ? ' aria-current="page"' : ''}>${t[1]}</button>`).join('')}</nav>
    <h2 class="sr" data-h tabindex="-1">${TITLES[tab]}</h2>`;
}
function accRow(label, act, cls) {
  return `<button class="ar${cls ? ` ${cls}` : ''}" data-act="${act}"><span>${label}</span></button>`;
}
function viewAccount() {
  const name = S.profile?.display_name || '';
  let html = `<div class="hd"><button data-act="accback" aria-label="Назад">←</button><h1 data-h tabindex="-1">Акаунт</h1><span></span></div>`;
  html += `<h2 class="asec">Профіль</h2><div class="agrp"><div class="ar"><span>Ім'я</span><span class="m">${esc(name)}</span></div>${S.email ? `<div class="ar"><span>Пошта</span><span class="m">${esc(S.email)}</span></div>` : ''}</div>`;
  html += `<h2 class="asec">Вигляд</h2><div class="agrp"><div class="ar"><span>Мова</span><div class="seg2" role="group" aria-label="Мова"><button class="on" data-act="lang" data-v="uk" aria-label="UK, українська" aria-pressed="true">UK</button><button data-act="lang" data-v="en" aria-label="EN, English" aria-pressed="false">EN</button></div></div>
    <div class="ar"><span>Тема</span><div class="seg2" role="group" aria-label="Тема"><button data-act="theme" data-v="light" aria-label="Світла тема" aria-pressed="false">${ICON_SUN}</button><button class="on" data-act="theme" data-v="dark" aria-label="Темна тема" aria-pressed="true">${ICON_MOON}</button></div></div></div>`;
  html += `<h2 class="asec">Допомога</h2><div class="agrp">${accRow('Повідомити про проблему', 'soon')}</div>`;
  html += `<h2 class="asec">Правове</h2><div class="agrp">${accRow('Політика конфіденційності', 'soon')}${accRow('Умови користування', 'soon')}</div>`;
  html += `<h2 class="asec">Небезпечна зона</h2>`;
  html += S.confirmDel
    ? confirmBox(
        'Ви впевнені, що хочете видалити акаунт? Усі ваші тренування й оплати буде видалено назавжди. Цю дію не можна скасувати.',
        'delno',
        'accdelyes',
        'Так, видалити',
      )
    : `<div class="agrp">${accRow('Видалити акаунт', 'accdel', 'dng')}</div>`;
  return `${html}<button class="cta sec login-btn acc-out" data-act="logout">Вийти</button>`;
}
function groupSelect(val, act) {
  return `<select class="sel" data-act="${act}" style="margin-bottom:10px" aria-label="Фільтр за типом тренування"><option value="">Усі типи</option>${STATS_GROUPS.map(
    (g) => `<option value="${g}"${val === g ? ' selected' : ''}>${STATS_GROUP_LABELS[g]}</option>`,
  ).join('')}</select>`;
}

function viewHome() {
  const g = S.group;
  const start = periodStart(S.period);
  const inP = data.filter((w) => w.date >= start && w.date <= TODAY && counted(w) && inGroup(w, g));
  const n0 = new Date();
  const k0 = (n0.getDay() + 6) % 7;
  const ws = new Date(n0.getFullYear(), n0.getMonth(), n0.getDate() - k0 + S.weekOff * 7);
  const we = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + 6);
  const wkStart = iso(ws);
  const wkEnd = iso(we);
  const inW = data.filter((w) => w.date >= wkStart && w.date <= wkEnd && counted(w) && inGroup(w, g));
  const lbl = { week: 'за тиждень', month: 'за місяць', quarter: 'за 3 місяці', year: 'за рік' }[S.period];
  const days = WD_MON.map((d, i) => {
    const dt = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + i);
    const di = iso(dt);
    const on = inW.some((w) => w.date === di);
    return `<div><div class="m" aria-hidden="true">${d}</div><div class="dot${on ? ' on' : ''}" aria-hidden="true"></div><div class="m" style="margin-top:4px" aria-hidden="true">${dt.getDate()}</div>${sr(`${d} ${dt.getDate()}: ${on ? 'є тренування' : 'немає тренувань'}`)}</div>`;
  }).join('');
  const rng =
    ws.getMonth() === we.getMonth()
      ? `${ws.getDate()}–${we.getDate()} ${MONTHS_GEN[we.getMonth()]}`
      : `${ws.getDate()} ${MONTHS_GEN[ws.getMonth()].slice(0, 3)} – ${we.getDate()} ${MONTHS_GEN[we.getMonth()].slice(0, 3)}`;
  const wlbl = S.weekOff === 0 ? 'Цей тиждень' : 'Тиждень';
  const cnt = {};
  inP.forEach((w) => {
    cnt[groupOf(w)] = (cnt[groupOf(w)] || 0) + 1;
  });
  const top = STATS_GROUPS.filter((x) => cnt[x]).sort((a, b) => cnt[b] - cnt[a]);
  const typeTiles = top.length
    ? `<div class="tg">${top.map((x) => `<div class="tc"><b>${cnt[x]}</b><span>${STATS_GROUP_LABELS[x]}</span></div>`).join('')}</div>`
    : '<div class="empty">Поки немає тренувань</div>';
  const last = data
    .slice(0, 3)
    .map((w) => {
      const d = parse(w.date);
      return `<button class="li" data-act="open" data-id="${w.id}"><span>${d.getDate()}.${p2(d.getMonth() + 1)} · ${esc(typeOf(w.type_id).name_uk)}</span><span class="m">${esc(summary(w))}</span></button>`;
    })
    .join('');
  return `${header('home')}
    <div class="pills" role="group" aria-label="Період">${PERIODS.map((p) => `<button class="${S.period === p[0] ? 'on' : ''}" data-act="period" data-v="${p[0]}" aria-pressed="${S.period === p[0]}">${p[1]}</button>`).join('')}</div>
    ${groupSelect(g, 'group')}
    <div class="row2"><div class="tile"><div class="big">${inP.length}</div><div class="m">${lbl}</div></div>${rightTile(g, inW.length)}</div>
    <div class="tile" id="weektile" role="group" aria-label="Перегляд тижня"><div class="wh"><button data-act="wprev" aria-label="Попередній тиждень">‹</button><span style="font-size:14px">${wlbl}</span><span class="m" style="flex:1;text-align:right;margin-right:6px">${rng}</span><button data-act="wnext" aria-label="Наступний тиждень"${S.weekOff >= 0 ? ' disabled' : ''}>›</button></div><div class="wk">${days}</div></div>
    <div class="tile"><h2 class="m">За типами</h2>${typeTiles}</div>
    <div class="tile"><h2 class="m">Останні активності</h2>${last || '<div class="empty">Тренувань поки немає</div>'}</div>
    <button class="cta" data-act="new">Додати тренування</button>`;
}

function viewHistory() {
  const h = S.hist;
  const first = new Date(h.y, h.m, 1);
  const dim = new Date(h.y, h.m + 1, 0).getDate();
  const off = (first.getDay() + 6) % 7;
  const prefix = `${h.y}-${p2(h.m + 1)}-`;
  let list = data.filter((w) => w.date.indexOf(prefix) === 0 && inGroup(w, h.group));
  const has = {};
  const cntd = {};
  list.forEach((w) => {
    has[w.date] = w.id;
    cntd[w.date] = (cntd[w.date] || 0) + 1;
  });
  if (h.day && h.day.indexOf(prefix) === 0) list = list.filter((w) => w.date === h.day);
  else h.day = '';
  let cells = '<div></div>'.repeat(off);
  for (let d = 1; d <= dim; d++) {
    const key = prefix + p2(d);
    const multi = cntd[key] > 1;
    cells += has[key]
      ? `<button type="button" class="w${h.day === key ? ' sel' : ''}" ${multi ? `data-act="day" data-v="${key}" aria-pressed="${h.day === key}"` : `data-act="open" data-id="${has[key]}"`} aria-label="${d} ${MONTHS_GEN[h.m]}${multi ? `, тренувань: ${cntd[key]}` : ''}">${d}</button>`
      : `<i>${d}</i>`;
  }
  const rows = list.length
    ? list
        .map((w) => {
          const dd = parse(w.date);
          return `<button class="rw" data-act="open" data-id="${w.id}"><span class="d">${dd.getDate()} ${MONTHS_GEN[dd.getMonth()].slice(0, 3)}</span><span class="w">${WD[dd.getDay()]}</span><span class="t">${esc(typeOf(w.type_id).name_uk)}</span><span class="s">${esc(summary(w))} ›</span></button>`;
        })
        .join('')
    : '<div class="empty">Тренувань за цей місяць немає</div>';
  return `${header('history')}${groupSelect(h.group, 'hgroup')}
    <div class="mh"><button data-act="mprev" aria-label="Попередній місяць">‹</button><h2 class="mt">${MONTHS[h.m]} ${h.y}</h2><button data-act="mnext" aria-label="Наступний місяць">›</button></div>
    <div class="cal" role="group" aria-label="Календар місяця">${WD_MON.map((x) => `<div>${x}</div>`).join('')}${cells}</div>
    ${h.day ? `<div class="pills" style="margin-top:12px"><button class="on" data-act="dayoff">${fmtLong(h.day).slice(0, -5)} <span aria-hidden="true">✕</span>${sr('— скинути фільтр дня')}</button></div>` : ''}
    <div class="hist">${rows}</div>
    <button class="cta" data-act="new">Додати тренування</button>`;
}

function reasonAdd() {
  const d = S.draft;
  const ty = d.type ? typeOf(d.type) : null;
  const m = [];
  if (!d.date) m.push('оберіть дату');
  else if (d.date > TODAY) m.push('дата не може бути в майбутньому');
  if (!ty) m.push('оберіть тип тренування');
  else {
    if (ty.kind === 'cardio' && !d.ck) m.push('оберіть вид кардіо');
    if ((ty.kind === 'cardio' || ty.kind === 'timed') && !(isPosInt(d.duration) && +d.duration <= LIMITS.durationMax))
      m.push('вкажіть тривалість у хвилинах (ціле число)');
    if (ty.has_distance && d.meters !== '' && !(isPosInt(d.meters) && +d.meters <= LIMITS.distanceMax))
      m.push('метри мають бути цілим числом');
  }
  return m.length ? `Кнопка «${d.editId ? 'Зберегти' : 'Додати'}» неактивна: ${m.join('; ')}.` : '';
}
function viewAdd() {
  const d = S.draft;
  const ty = d.type ? typeOf(d.type) : null;
  const e = d.errors;
  const activeTypes = catalog.activity_types.filter((t) => t.is_active || t.id === d.type);
  let html = `<div class="hd"><button data-act="cancel" aria-label="Назад">←</button><h1 data-h tabindex="-1">${d.editId ? 'Редагувати тренування' : 'Додати тренування'}</h1><span></span></div>`;
  html += `${fld('f-date', 'Дата', { req: 1, style: 'margin-top:6px' })}<input class="inp${e.date ? ' err' : ''}" id="f-date" type="date" data-f="date" value="${d.date}" max="${TODAY}" aria-required="true"${invAttr('err-f-date', e.date)}>${errHtml('err-f-date', e.date)}`;
  html += `${fld('f-type', 'Тип тренування', { req: 1 })}<select class="sel${e.type ? ' err' : ''}" id="f-type" data-f="type" data-rerender="1" aria-required="true"${invAttr('err-f-type', e.type)}><option value="">Оберіть тип</option>${activeTypes
    .map((t) => `<option value="${t.id}"${d.type === t.id ? ' selected' : ''}>${esc(t.name_uk)}</option>`)
    .join('')}</select>${errHtml('err-f-type', e.type)}`;
  if (ty && ty.kind === 'cardio') {
    html += `${fld('f-ck', 'Вид кардіо', { req: 1 })}<select class="sel${e.ck ? ' err' : ''}" id="f-ck" data-f="ck" aria-required="true"${invAttr('err-f-ck', e.ck)}><option value="">Оберіть вид</option>${catalog.cardio_kinds
      .filter((c) => c.is_active || c.id === d.ck)
      .map((c) => `<option value="${c.id}"${d.ck === c.id ? ' selected' : ''}>${esc(c.name_uk)}</option>`)
      .join('')}</select>${errHtml('err-f-ck', e.ck)}`;
  }
  if (ty && (ty.kind === 'cardio' || ty.kind === 'timed')) {
    html += `${fld('f-duration', 'Тривалість, хв', { req: 1 })}<input class="inp${e.duration ? ' err' : ''}" id="f-duration" type="number" inputmode="numeric" min="${LIMITS.durationMin}" max="${LIMITS.durationMax}" step="1" data-f="duration" value="${esc(d.duration)}" placeholder="наприклад 45" aria-required="true"${invAttr('err-f-duration', e.duration)}>${errHtml('err-f-duration', e.duration)}`;
  }
  if (ty && ty.has_distance) {
    html += `${fld('f-meters', 'Метри', { hint: "(необов'язково, можна дописати після плавання)" })}<input class="inp${e.meters ? ' err' : ''}" id="f-meters" type="number" inputmode="numeric" min="${LIMITS.distanceMin}" max="${LIMITS.distanceMax}" step="1" data-f="meters" value="${esc(d.meters)}" placeholder="наприклад 500"${invAttr('err-f-meters', e.meters)}>${errHtml('err-f-meters', e.meters)}`;
  }
  if (d.editId)
    html += `${fld('f-comment', 'Коментар', { hint: "(необов'язково)" })}<textarea class="inp" id="f-comment" maxlength="${LIMITS.commentMax}" rows="3" data-f="comment" placeholder="Коментар до тренування">${esc(d.comment || '')}</textarea>`;
  if (d.editId) {
    html += S.confirmDel
      ? confirmBox('Ви впевнені, що хочете видалити тренування? Цю дію не можна скасувати.', 'delno', 'delyes', 'Так, видалити')
      : '<button class="delbtn" data-act="del">Видалити тренування</button>';
  }
  if (S.confirmLoss)
    html += confirmBox(
      'Усі вправи цього тренування буде видалено, бо новий тип їх не має. Продовжити?',
      'lossno',
      'lossyes',
      'Так, змінити',
    );
  html += `${noteHtml()}<div style="height:20px"></div><span class="sr" id="mainhint">${draftOk() ? '' : reasonAdd()}</span>`;
  return `${html}<button class="cta" id="mainbtn"${draftOk() ? '' : ' disabled'} aria-describedby="mainhint" data-act="save">${d.editId ? 'Зберегти' : 'Додати'}</button>`;
}

function viewSuccess() {
  const w = byId(S.route.id);
  const ty = typeOf(w.type_id);
  return `<div class="ok"><div class="c" aria-hidden="true">✓</div><h1 data-h tabindex="-1">Тренування додано</h1><div class="sm">${esc(ty.name_uk)}<br>${fmtLong(w.date)}${summary(w) && ty.kind !== 'strength' ? ` · ${esc(summary(w))}` : ''}</div></div>
    ${noteHtml()}
    <button class="cta stack" data-act="open" data-id="${w.id}">Перейти до тренування</button><button class="cta sec" data-act="home">На головну</button>`;
}

// ---------- оплати (пакети занять) ----------
const groupOfType = (id) => typeOf(id)?.stats_group ?? id;
const packSummary = () => summarizePayments(payments, data.filter(counted), groupOfType);
const stateOf = (p) => packSummary().find((x) => x.payment.id === p.id);
const STATE_LABEL = { pending: 'Не активована', closed: 'Закрита' };
function stateLabel(x) {
  return STATE_LABEL[x.state] ?? (x.used >= x.total ? 'Використана' : 'Активна');
}
// Плитка пакета для групи: null, якщо для групи немає оплат.
function pack(g) {
  if (!g || !payments.some((q) => groupOfType(q.type_id) === g)) return null;
  const a = activePack(packSummary(), g);
  if (!a) return { none: true };
  const used = Math.min(a.used, a.total);
  return { total: a.total, used, left: a.total - used };
}
function rightTile(g, weekCount) {
  const p = pack(g);
  if (p && p.none) return '<div class="tile"><div class="big">—</div><div class="m">немає активної оплати</div></div>';
  if (!p)
    return `<div class="tile"><div class="big">${weekCount}</div><div class="m">${S.weekOff === 0 ? 'за цей тиждень' : 'за обраний тиждень'}</div></div>`;
  const segs = Array.from({ length: p.total }, (_, i) => `<i class="${i < p.used ? 'on' : ''}"></i>`).join('');
  return `<div class="tile${p.left ? '' : ' full'}"><div class="big">${p.used}<span class="of"> з ${p.total}</span></div><div class="segs" aria-hidden="true">${segs}</div><div class="m">${p.left ? `лишилось ${p.left}` : 'пакет закінчився'}</div></div>`;
}
const weekLabel = () => {
  const n0 = new Date();
  const k0 = (n0.getDay() + 6) % 7;
  const ws = new Date(n0.getFullYear(), n0.getMonth(), n0.getDate() - k0 + S.weekOff * 7);
  const we = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + 6);
  return `${ws.getDate()} ${MONTHS_GEN[ws.getMonth()]} – ${we.getDate()} ${MONTHS_GEN[we.getMonth()]}`;
};
const payFinder = (id) => payments.find((x) => x.id === id);

function viewPayments() {
  const rows = payments.length
    ? payments
        .slice()
        .sort((a, b) => (a.paid_on < b.paid_on ? 1 : a.paid_on > b.paid_on ? -1 : 0))
        .map((p) => {
          const dd = parse(p.paid_on);
          return `<button class="rw" data-act="payopen" data-id="${p.id}"><span class="d">${dd.getDate()} ${MONTHS_GEN[dd.getMonth()].slice(0, 3)}</span><span class="t">${esc(typeOf(p.type_id)?.name_uk ?? p.type_id)}</span><span class="s">${p.sessions_count} занять${p.amount ? ` · ${p.amount} ₴` : ''}${p.activated_on ? '' : ' · не активована'}</span></button>`;
        })
        .join('')
    : '<div class="empty"><b style="display:block;font-size:17px;color:#e8ecef;margin-bottom:8px">Оплат ще немає</b>Тут зʼявляться оплати пакетів занять, наприклад йоги чи стретчингу.<br>Якщо за заняття платити не потрібно, нічого додавати не треба.</div>';
  return `${header('payments')}<div class="hist" style="margin-top:0">${rows}</div><button class="cta" data-act="newpay">Додати оплату</button>`;
}
function viewPayDetail() {
  const p = payFinder(S.route.id);
  if (!p) return `${header('payments')}<div class="empty">Оплату не знайдено</div>`;
  const dd = parse(p.paid_on);
  const ps = stateOf(p);
  const rows =
    drow('Дата оплати', `${dd.getDate()} ${MONTHS_GEN[dd.getMonth()]} ${dd.getFullYear()}`) +
    drow('Тип', esc(typeOf(p.type_id)?.name_uk ?? p.type_id)) +
    drow('Занять оплачено', p.sessions_count) +
    drow('Сума', p.amount ? `${p.amount} ₴` : '<span class="m">не вказано</span>') +
    drow('Статус', stateLabel(ps)) +
    (p.activated_on
      ? drow('Активована', fmtLong(p.activated_on).slice(0, -5)) + drow('Використано', `${ps.used} з ${p.sessions_count}`)
      : '') +
    drow('Нотатка', p.note ? esc(p.note) : '<span class="m">не вказано</span>');
  let tail = '';
  if (ps.state === 'pending') {
    if (S.confirmDel) {
      const cur = activePack(packSummary(), groupOfType(p.type_id));
      const burn = cur && cur.remaining > 0 ? `Поточна оплата ще має невикористані заняття (${cur.remaining}). Вони згорять. ` : '';
      tail = confirmBox(
        `${burn}Активувати цю оплату? Лічильник почнеться з 0 з ${p.sessions_count}.`,
        'delno',
        'actyes',
        S.paySaving ? 'Активуємо…' : 'Так, активувати',
        S.paySaving,
      );
    } else tail = '<div style="height:70px"></div><button class="cta" data-act="actask">Активувати</button>';
  }
  return `<div class="hd"><button data-act="paycancel" aria-label="Назад">←</button><h1 data-h tabindex="-1">Оплата</h1><button class="r ic" data-act="payedit" aria-label="Редагувати">${ICON_EDIT}</button></div><div class="tile dtl">${rows}</div>${payErrBox()}${tail}`;
}
const payErrBox = () => (S.payError ? `<div class="errbox" id="payerr" role="alert">${sr('Помилка: ')}${esc(S.payError)}</div>` : '');
const payLocked = (d) => !!(d.editId && payFinder(d.editId)?.activated_on);
const payLate = (d) => !!(d.editId && payFinder(d.editId)?.activated_on && d.date > payFinder(d.editId).activated_on);
function payOk() {
  const d = S.pdraft;
  return !!d.date && d.date <= TODAY && !!d.type && !Object.keys(validatePaymentFields(d)).length && !payLate(d);
}
// Помилку поля показуємо, коли в ньому щось введено або поле вже зачепили.
const payFieldErr = (k) => {
  const d = S.pdraft;
  return d.touched?.[k] || String(d[k] ?? '').trim() !== '' ? validatePaymentFields(d)[k] || '' : '';
};
function reasonPay() {
  const d = S.pdraft;
  const m = [];
  if (!d.date) m.push('оберіть дату');
  else if (d.date > TODAY) m.push('дата не може бути в майбутньому');
  else if (payLate(d)) m.push('дата оплати не може бути пізніше за активацію');
  if (!d.type) m.push('оберіть тип');
  const fe = validatePaymentFields(d);
  if (fe.sessions) m.push(fe.sessions.charAt(0).toLowerCase() + fe.sessions.slice(1));
  if (fe.amount) m.push(fe.amount.charAt(0).toLowerCase() + fe.amount.slice(1));
  return m.length ? `Кнопка «${d.editId ? 'Зберегти' : 'Додати'}» неактивна: ${m.join('; ')}.` : '';
}
function syncPay(f) {
  const d = S.pdraft;
  d.touched = d.touched || {};
  if (f) d.touched[f] = true;
  for (const k of ['sessions', 'amount']) {
    const m = payFieldErr(k);
    const el = document.getElementById(`err-${k}`);
    if (el) {
      el.innerHTML = errInner(m);
      el.hidden = !m;
    }
    const inp = app.querySelector(`[data-pf="${k}"]`);
    if (inp) {
      inp.classList.toggle('err', !!m);
      if (m) inp.setAttribute('aria-invalid', 'true');
      else inp.removeAttribute('aria-invalid');
    }
  }
  const eb = document.getElementById('payerr');
  if (eb) {
    S.payError = null;
    eb.remove();
  }
  const b = document.getElementById('paybtn');
  if (b) b.disabled = !payOk() || !!S.paySaving;
  const h = document.getElementById('mainhint');
  if (h) h.textContent = payOk() ? '' : reasonPay();
}
function viewAddPay() {
  const d = S.pdraft;
  const lk = payLocked(d);
  const dis = lk || S.paySaving ? ' disabled' : '';
  const lkTxt = lk ? ' <span class="m">(зафіксовано після активації)</span>' : '';
  const sErr = payFieldErr('sessions');
  const aErr = payFieldErr('amount');
  const late = payLate(d);
  return `<div class="hd"><button data-act="paycancel" aria-label="Назад">←</button><h1 data-h tabindex="-1">${d.editId ? 'Редагувати оплату' : 'Додати оплату'}</h1><span></span></div>
    ${lk ? '<div class="note" style="margin:0 0 6px;text-align:left">Оплату активовано: змінити тепер можна лише нотатку.</div>' : ''}
    ${fld('pf-date', `Дата оплати${lkTxt}`, { req: 1, style: 'margin-top:6px' })}<input class="inp${late ? ' err' : ''}" id="pf-date" type="date" data-pf="date" value="${d.date}" max="${TODAY}" aria-required="true"${invAttr('err-pf-date', late)}${dis}>${late ? errHtml('err-pf-date', 'Дата оплати не може бути пізніше за активацію') : ''}
    ${fld('pf-type', `Тип${lkTxt}`, { req: 1 })}<select class="sel" id="pf-type" data-pf="type" aria-required="true"${dis}><option value="">Оберіть тип</option>${catalog.activity_types
      .filter((t) => t.is_active || t.id === d.type)
      .map((t) => `<option value="${t.id}"${d.type === t.id ? ' selected' : ''}>${esc(t.name_uk)}</option>`)
      .join('')}</select>
    ${fld('pf-sessions', `Кількість занять${lkTxt}`, { req: 1 })}<input class="inp${sErr ? ' err' : ''}" id="pf-sessions" type="number" inputmode="numeric" min="${LIMITS.paySessionsMin}" max="${LIMITS.paySessionsMax}" step="1" data-pf="sessions" value="${esc(d.sessions)}" placeholder="наприклад 8" aria-required="true" aria-describedby="err-sessions"${sErr ? ' aria-invalid="true"' : ''}${dis}><div class="errm" id="err-sessions" aria-live="polite"${sErr ? '' : ' hidden'}>${errInner(sErr)}</div>
    ${fld('pf-amount', `Сума, ₴${lkTxt}`, { hint: "(необов'язково)" })}<input class="inp${aErr ? ' err' : ''}" id="pf-amount" type="number" inputmode="numeric" min="${LIMITS.payAmountMin}" max="${LIMITS.payAmountMax}" step="1" data-pf="amount" value="${esc(d.amount)}" placeholder="наприклад 1600" aria-describedby="err-amount"${aErr ? ' aria-invalid="true"' : ''}${dis}><div class="errm" id="err-amount" aria-live="polite"${aErr ? '' : ' hidden'}>${errInner(aErr)}</div>
    ${fld('pf-note', 'Нотатка', { hint: "(необов'язково)" })}<textarea class="inp" id="pf-note" maxlength="${LIMITS.commentMax}" rows="3" data-pf="note" placeholder="Наприклад: оплата готівкою"${S.paySaving ? ' disabled' : ''}>${esc(d.note || '')}</textarea>${payErrBox()}${
      d.editId
        ? S.confirmDel
          ? confirmBox(
              'Ви впевнені, що хочете видалити оплату? Цю дію не можна скасувати.',
              'delno',
              'paydelyes',
              S.paySaving ? 'Видаляємо…' : 'Так, видалити',
              S.paySaving,
            )
          : '<button class="delbtn" data-act="del">Видалити оплату</button>'
        : ''
    }
    <div style="height:90px"></div><span class="sr" id="mainhint">${payOk() ? '' : reasonPay()}</span><button class="cta" id="paybtn"${payOk() && !S.paySaving ? '' : ' disabled'} aria-describedby="mainhint" data-act="paysave">${S.paySaving && !S.confirmDel ? 'Зберігаємо…' : d.editId ? 'Зберегти' : 'Додати'}</button>`;
}
function viewPaySuccess() {
  const p = payFinder(S.route.id);
  if (!p) return viewPayments();
  return `<div class="ok"><div class="c" aria-hidden="true">✓</div><h1 data-h tabindex="-1">Оплату додано</h1><div class="sm">${esc(typeOf(p.type_id)?.name_uk ?? p.type_id)}<br>${fmtLong(p.paid_on)} · ${p.sessions_count} занять${p.amount ? ` · ${p.amount} ₴` : ''}${p.note ? `<br>${esc(p.note)}` : ''}</div></div>
    <button class="cta stack" data-act="payact" data-id="${p.id}">Активувати оплату</button><button class="cta sec" data-act="home">На головну</button>`;
}

const drow = (l, v) => `<div class="dr"><span class="m">${l}</span><span>${v}</span></div>`;
function viewWorkout() {
  const w = byId(S.route.id);
  if (!w) return `${header('home')}<div class="empty">Тренування не знайдено</div>`;
  const ty = typeOf(w.type_id);
  const dd = parse(w.date);
  const strength = ty.kind === 'strength';
  let html = `<div class="hd"><button data-act="backto" aria-label="Назад">←</button><h1 data-h tabindex="-1">${esc(ty.name_uk)}</h1><button class="r ic" data-act="editw" aria-label="Редагувати">${ICON_EDIT}</button></div>`;
  let rows = drow('Дата', `${dd.getDate()} ${MONTHS_GEN[dd.getMonth()]} ${dd.getFullYear()}, ${WD[dd.getDay()]}`);
  if (ty.kind === 'cardio' && w.cardio_kind_id) rows += drow('Вид', esc(cardioName(w.cardio_kind_id)));
  if (w.duration_min) rows += drow('Тривалість', `${w.duration_min} хв`);
  if (ty.has_distance) rows += drow('Метри', w.distance_m != null ? `${w.distance_m} м` : '<span class="m">не вказано</span>');
  if (S.editCm) {
    rows += `<div class="dr col"><label class="m" for="cmt">Коментар</label><textarea class="inp" id="cmt" maxlength="${LIMITS.commentMax}" rows="3" placeholder="Коментар до тренування">${esc(w.comment || '')}</textarea><div style="display:flex;gap:8px;margin-top:8px"><button class="mini" data-act="cmcancel">Скасувати</button><button class="mini pri" data-act="cmsave">Зберегти</button></div></div>`;
  } else {
    rows += `<button class="dr cmb" data-act="cmedit"><span class="m">Коментар</span><span class="${w.comment ? '' : 'addtx'}">${w.comment ? esc(w.comment) : 'Додати'}</span></button>`;
  }
  html += `<div class="tile dtl">${rows}</div>`;
  if (strength) {
    html += '<h2 class="lb" style="margin-top:4px">Вправи</h2>';
    html += w.exercises.length
      ? w.exercises
          .map(
            (x, xi) =>
              `<button class="card" data-act="exedit" data-i="${xi}"><b style="font-size:15px">${esc(exName(x.exercise_id))}</b>${x.sets
                .map(
                  (s, i) =>
                    `<div class="sr"><span>${i + 1} підхід</span><span>${s.weight != null ? `${s.weight} кг × ${s.reps}` : `${s.reps} повт.`}</span></div>`,
                )
                .join('')}</button>`,
          )
          .join('')
      : '<div class="empty">Вправ ще немає</div>';
    html += '<div style="height:70px"></div><button class="cta" data-act="exnew">Додати вправу</button>';
  }
  return html;
}

function reasonEx() {
  const f = S.exf;
  const m = [];
  if (!f.name) m.push('оберіть вправу');
  if (!f.sets.every(setOk)) m.push('у кожному підході вкажіть повтори (ціле число), вага цілим числом або порожньо');
  return m.length ? `Кнопка «Зберегти вправу» неактивна: ${m.join('; ')}.` : '';
}
function viewExForm() {
  const f = S.exf;
  let html = `<div class="hd"><button data-act="exback" aria-label="Назад">←</button><h1 data-h tabindex="-1">${f.index != null ? 'Вправа' : 'Додати вправу'}</h1><span></span></div>`;
  html += `${fld('ef-name', 'Вправа', { req: 1, style: 'margin-top:6px' })}<select class="sel${f.err.name ? ' err' : ''}" id="ef-name" data-ef="name" aria-required="true"${invAttr('err-ef-name', f.err.name)}><option value="">Оберіть вправу</option>${catalog.exercises
    .filter((x) => x.is_active || x.id === f.name)
    .map((x) => `<option value="${x.id}"${f.name === x.id ? ' selected' : ''}>${esc(x.name_uk)}</option>`)
    .join('')}</select>${errHtml('err-ef-name', f.err.name)}`;
  if (f.name) {
    const last = lastResultForExercise(
      data.filter((w) => w.id !== S.route.id),
      f.name,
    );
    if (last)
      html += `<div class="hint">Минулого разу (${fmtLong(last.date)}): ${last.sets.map((s) => (s.weight != null ? `${s.weight}×${s.reps}` : `${s.reps} повт.`)).join(', ')}</div>`;
  }
  html += '<h2 class="lb">Підходи</h2>';
  html += f.sets
    .map(
      (s, i) =>
        `<div class="setrow"><span class="n" aria-hidden="true">${i + 1}</span><div class="u"><input class="inp" type="number" inputmode="numeric" min="${LIMITS.weightMin}" max="${LIMITS.weightMax}" step="1" placeholder="вага" aria-label="Вага в кілограмах, підхід ${i + 1} (необов'язково)" data-s="${i}" data-k="w" value="${esc(s.w)}"><span aria-hidden="true">кг</span></div>` +
        `<div class="u"><input class="inp${f.err[`r${i}`] ? ' err' : ''}" type="number" inputmode="numeric" min="${LIMITS.repsMin}" max="${LIMITS.repsMax}" step="1" placeholder="повтори" aria-label="Повтори, підхід ${i + 1} (обов'язково)" aria-required="true"${invAttr('err-sets', f.err[`r${i}`])} data-s="${i}" data-k="r" value="${esc(s.r)}"><span aria-hidden="true">повт.</span></div>` +
        `${f.sets.length > 1 ? `<button class="x" data-act="rmset" data-i="${i}" aria-label="Прибрати підхід ${i + 1}">✕</button>` : ''}</div>`,
    )
    .join('');
  html += `${errHtml('err-sets', f.err.sets)}<button class="add" data-act="addset">Додати підхід</button><div class="m">Вагу можна лишити порожньою (наприклад підтягування).</div>`;
  if (f.index != null) html += '<button class="danger" data-act="exdel">Видалити вправу</button>';
  return `${html}${noteHtml()}<div style="height:70px"></div><span class="sr" id="mainhint">${exOk() ? '' : reasonEx()}</span><button class="cta" id="mainbtn"${exOk() ? '' : ' disabled'} aria-describedby="mainhint" data-act="exsave">Зберегти вправу</button>`;
}

// Після перемальовування екрана повертаємо фокус туди, де він був (або на потрібний елемент), щоб клавіатура не губилась.
const KEY_ATTRS = ['id', 'data-act', 'data-v', 'data-id', 'data-i', 'data-f', 'data-pf', 'data-ef', 'data-s', 'data-k'];
function focusSel(el) {
  if (!el || el === document.body || !app.contains(el)) return null;
  const parts = KEY_ATTRS.map((a) => (el.hasAttribute(a) ? `[${a}="${CSS.escape(el.getAttribute(a))}"]` : '')).join('');
  return parts ? el.tagName.toLowerCase() + parts : null;
}
function render() {
  const r = S.route.name;
  const views = {
    home: viewHome,
    history: viewHistory,
    payments: viewPayments,
    addpay: viewAddPay,
    paydetail: viewPayDetail,
    paysuccess: viewPaySuccess,
    add: viewAdd,
    success: viewSuccess,
    workout: viewWorkout,
    exform: viewExForm,
    account: viewAccount,
  };
  const explicit = S.focusSel;
  const prevSel = explicit || focusSel(document.activeElement);
  S.focusSel = null;
  app.innerHTML = (views[r] || viewHome)();
  document.title = `${TITLES[r] || 'N-Gym'} — N-Gym`;
  let target = null;
  let scroll = false;
  if (S.focusHead) target = app.querySelector('[data-h]');
  else if (explicit) {
    target = app.querySelector(explicit);
    scroll = true;
  } else if (S.focusAuto) {
    target = app.querySelector('[data-autofocus]');
    scroll = true;
  } else if (prevSel) target = app.querySelector(prevSel);
  S.focusHead = false;
  S.focusAuto = false;
  if (target && !target.disabled) target.focus({ preventScroll: !scroll });
}

// ---------- форми ----------
function newDraft(w) {
  S.draft = w
    ? {
        editId: w.id,
        date: w.date,
        type: w.type_id,
        duration: w.duration_min ?? '',
        meters: w.distance_m ?? '',
        ck: w.cardio_kind_id ?? '',
        comment: w.comment ?? '',
        errors: {},
      }
    : { date: TODAY, type: '', duration: '', meters: '', ck: '', errors: {} };
}
const isPosInt = (v) => v !== '' && Number.isInteger(+v) && +v > 0;
function draftOk() {
  const d = S.draft;
  const ty = d.type ? typeOf(d.type) : null;
  if (!d.date || d.date > TODAY || !ty) return false;
  if (ty.kind === 'cardio' && !d.ck) return false;
  if ((ty.kind === 'cardio' || ty.kind === 'timed') && !(isPosInt(d.duration) && +d.duration <= LIMITS.durationMax)) return false;
  if (ty.has_distance && d.meters !== '' && !(isPosInt(d.meters) && +d.meters <= LIMITS.distanceMax)) return false;
  return true;
}
function setOk(s) {
  const r = +s.r;
  const w = s.w === '' ? null : +s.w;
  return (
    s.r !== '' &&
    Number.isInteger(r) &&
    r >= LIMITS.repsMin &&
    r <= LIMITS.repsMax &&
    (w === null || (Number.isInteger(w) && w >= LIMITS.weightMin && w <= LIMITS.weightMax))
  );
}
const exOk = () => !!S.exf.name && S.exf.sets.length > 0 && S.exf.sets.every(setOk);
function syncBtn() {
  const b = document.getElementById('mainbtn');
  if (!b) return;
  b.disabled = S.route.name === 'add' ? !draftOk() : S.route.name === 'exform' ? !exOk() : false;
  const h = document.getElementById('mainhint');
  if (h)
    h.textContent = S.route.name === 'add' ? (draftOk() ? '' : reasonAdd()) : S.route.name === 'exform' ? (exOk() ? '' : reasonEx()) : '';
}
function focusFirstError(e) {
  const k = ['date', 'type', 'ck', 'duration', 'meters'].find((x) => e[x]);
  if (k) S.focusSel = `[data-f="${k}"]`;
}
function saveDraft() {
  const d = S.draft;
  const ty = d.type ? typeOf(d.type) : null;
  if (!draftOk()) {
    const e = {};
    if (!d.date) e.date = 'Оберіть дату';
    else if (d.date > TODAY) e.date = 'Дата не може бути в майбутньому';
    if (!ty) e.type = 'Оберіть тип тренування';
    if (ty && ty.kind === 'cardio' && !d.ck) e.ck = 'Оберіть вид кардіо';
    if (ty && (ty.kind === 'cardio' || ty.kind === 'timed') && !isPosInt(d.duration))
      e.duration = 'Вкажіть тривалість у хвилинах (ціле число)';
    d.errors = e;
    focusFirstError(e);
    render();
    return;
  }
  if (!d.editId) {
    const ap = activePack(packSummary(), ty.stats_group);
    if (ap && d.date >= ap.payment.activated_on && ap.used >= ap.total) {
      d.errors = { type: `Оплачені заняття закінчились (${ap.total} з ${ap.total}). Спочатку додай і активуй нову оплату.` };
      focusFirstError(d.errors);
      render();
      return;
    }
  }
  const old = d.editId ? byId(d.editId) : null;
  if (old && kindOf(old) === 'strength' && (old.exercises ?? []).length && ty.kind !== 'strength' && !d.okLoss) {
    S.confirmLoss = true;
    S.focusAuto = true;
    render();
    return;
  }
  let w;
  if (old) {
    w = old;
    w.comment = (d.comment || '').trim();
  } else {
    w = { id: uid(), user_id: S.profile?.id ?? 'nazar', comment: '' };
    data.push(w);
  }
  w.date = d.date;
  w.type_id = d.type;
  delete w.duration_min;
  delete w.distance_m;
  delete w.cardio_kind_id;
  if (ty.kind === 'cardio' || ty.kind === 'timed') w.duration_min = +d.duration;
  if (ty.has_distance && d.meters !== '') w.distance_m = +d.meters;
  if (ty.kind === 'cardio') w.cardio_kind_id = d.ck;
  if (ty.kind === 'strength') w.exercises = w.exercises ?? [];
  else delete w.exercises;
  if (!w.comment) delete w.comment;
  sortData();
  persist(w);
  if (old) {
    toast(SAVED);
    go('workout', { id: w.id });
  } else go('success', { id: w.id });
}
function openExForm(wid, index) {
  const w = byId(wid);
  const x = index != null ? w.exercises[index] : null;
  S.exf = x
    ? { index, name: x.exercise_id, sets: x.sets.map((s) => ({ w: s.weight != null ? String(s.weight) : '', r: String(s.reps) })), err: {} }
    : { index: null, name: '', sets: [{ w: '', r: '' }], err: {} };
  go('exform', { id: wid });
}
function saveEx() {
  const f = S.exf;
  const w = byId(S.route.id);
  const err = {};
  if (!f.name) err.name = 'Оберіть вправу';
  f.sets.forEach((s, i) => {
    if (!setOk(s)) err[`r${i}`] = true;
  });
  if (Object.keys(err).some((k) => k !== 'name'))
    err.sets = `Повтори: ціле число від ${LIMITS.repsMin}. Вага: ціле число від ${LIMITS.weightMin} або порожньо`;
  f.err = err;
  if (Object.keys(err).length) {
    const bad = f.sets.findIndex((s) => !setOk(s));
    S.focusSel = err.name ? '[data-ef="name"]' : `[data-s="${bad}"][data-k="r"]`;
    render();
    return;
  }
  const sets = f.sets.map((s) => (s.w === '' ? { reps: +s.r } : { reps: +s.r, weight: +s.w }));
  if (f.index != null) w.exercises[f.index] = { exercise_id: f.name, sets };
  else w.exercises.push({ exercise_id: f.name, sets });
  persist(w);
  toast(SAVED);
  go('workout', { id: w.id });
}

// ---------- події ----------
app.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-act]');
  if (!t) return;
  if (t.tagName === 'SELECT') return;
  const a = t.getAttribute('data-act');
  const v = t.getAttribute('data-v');
  const id = t.getAttribute('data-id');
  const actions = {
    account: () => {
      S.accBack = S.route.name;
      go('account');
    },
    accback: () => go(S.accBack || 'home'),
    soon: () => toast(SOON),
    accdel: () => {
      S.retSel = focusSel(t);
      S.confirmDel = true;
      S.focusAuto = true;
      render();
    },
    accdelyes: () => {
      S.confirmDel = false;
      S.focusSel = S.retSel || null;
      render();
      toast(SOON);
    },
    tab: () => {
      S.noHead = true;
      go(v);
    },
    home: () => go('home'),
    period: () => {
      S.period = v;
      render();
    },
    new: () => {
      S.back = S.route.name === 'history' ? 'history' : 'home';
      newDraft();
      go('add');
    },
    cancel: () => {
      if (S.draft && S.draft.editId) go('workout', { id: S.draft.editId });
      else go(S.back === 'history' ? 'history' : 'home');
    },
    save: saveDraft,
    open: () => go('workout', { id }),
    backto: () => go(S.back),
    editw: () => {
      newDraft(byId(S.route.id));
      go('add');
    },
    wprev: () => {
      S.weekOff--;
      render();
      announce(`Показано: ${weekLabel()}`);
    },
    wnext: () => {
      if (S.weekOff < 0) S.weekOff++;
      render();
      announce(`Показано: ${weekLabel()}`);
    },
    day: () => {
      S.hist.day = v;
      render();
    },
    dayoff: () => {
      S.hist.day = '';
      render();
    },
    mprev: () => {
      S.hist.day = '';
      S.hist.m--;
      if (S.hist.m < 0) {
        S.hist.m = 11;
        S.hist.y--;
      }
      render();
      announce(`${MONTHS[S.hist.m]} ${S.hist.y}`);
    },
    mnext: () => {
      S.hist.day = '';
      S.hist.m++;
      if (S.hist.m > 11) {
        S.hist.m = 0;
        S.hist.y++;
      }
      render();
      announce(`${MONTHS[S.hist.m]} ${S.hist.y}`);
    },
    cmedit: () => {
      S.editCm = true;
      render();
      document.getElementById('cmt')?.focus();
    },
    cmcancel: () => {
      S.editCm = false;
      S.focusSel = '[data-act="cmedit"]';
      render();
    },
    cmsave: () => {
      const w = byId(S.route.id);
      w.comment = document.getElementById('cmt').value.trim();
      S.editCm = false;
      persist(w);
      toast(USE_SUPABASE ? 'Коментар збережено' : 'Коментар збережено на цій сторінці');
      S.focusSel = '[data-act="cmedit"]';
      render();
    },
    lossno: () => {
      S.confirmLoss = false;
      S.focusSel = '[data-act="save"]';
      render();
    },
    lossyes: () => {
      S.draft.okLoss = true;
      S.confirmLoss = false;
      saveDraft();
    },
    del: () => {
      S.retSel = focusSel(t);
      S.confirmDel = true;
      S.focusAuto = true;
      render();
    },
    delno: () => {
      S.confirmDel = false;
      S.focusSel = S.retSel || null;
      render();
    },
    delyes: () => {
      const id0 = S.draft.editId;
      data = data.filter((w) => w.id !== id0);
      remove(id0);
      toast(USE_SUPABASE ? 'Тренування видалено' : 'Тренування видалено на цій сторінці');
      go(S.back);
    },
    exnew: () => openExForm(S.route.id, null),
    exedit: () => openExForm(S.route.id, +t.getAttribute('data-i')),
    exback: () => go('workout', { id: S.route.id }),
    addset: () => {
      S.exf.sets.push({ w: '', r: '' });
      render();
    },
    rmset: () => {
      S.exf.sets.splice(+t.getAttribute('data-i'), 1);
      render();
    },
    exsave: saveEx,
    exdel: () => {
      const w = byId(S.route.id);
      w.exercises.splice(S.exf.index, 1);
      persist(w);
      toast(USE_SUPABASE ? 'Вправу видалено' : 'Вправу видалено на цій сторінці');
      go('workout', { id: S.route.id });
    },
    newpay: () => {
      S.pdraft = { date: TODAY, type: '', sessions: '', amount: '', note: '', touched: {} };
      go('addpay');
    },
    paycancel: () => {
      if (S.route.name === 'addpay' && S.pdraft?.editId) go('paydetail', { id: S.pdraft.editId });
      else go('payments');
    },
    payopen: () => go('paydetail', { id }),
    payact: () => {
      go('paydetail', { id });
      S.retSel = '[data-act="actask"]';
      S.confirmDel = true;
      S.focusAuto = true;
      render();
    },
    actask: () => {
      S.retSel = focusSel(t);
      S.confirmDel = true;
      S.focusAuto = true;
      render();
    },
    actyes: async () => {
      if (S.paySaving) return;
      const p = payFinder(S.route.id);
      const rid = p.id;
      S.paySaving = true;
      S.payError = null;
      render();
      const err = await payRequest(() => activatePayment(rid, TODAY));
      S.paySaving = false;
      if (err) {
        if (S.route.id === rid) {
          S.payError = err;
          render();
        }
        return;
      }
      p.activated_on = TODAY;
      S.confirmDel = false;
      toast('Оплату активовано');
      render();
    },
    payedit: () => {
      const p = payFinder(S.route.id);
      S.pdraft = {
        editId: p.id,
        date: p.paid_on,
        type: p.type_id,
        sessions: String(p.sessions_count),
        amount: p.amount ? String(p.amount) : '',
        note: p.note || '',
        touched: {},
      };
      go('addpay');
    },
    paydelyes: async () => {
      if (S.paySaving) return;
      const eid = S.pdraft.editId;
      S.paySaving = true;
      S.payError = null;
      render();
      const err = await payRequest(() => deletePayment(eid));
      S.paySaving = false;
      if (err) {
        S.payError = err;
        render();
        return;
      }
      payments = payments.filter((x) => x.id !== eid);
      toast('Оплату видалено');
      go('payments');
    },
    // Екран успіху показуємо лише після того, як база підтвердила збереження.
    paysave: async () => {
      const d = S.pdraft;
      if (S.paySaving || !payOk()) return;
      const old = d.editId ? payFinder(d.editId) : null;
      // Після активації змінюється лише нотатка: решту беремо з наявної оплати.
      const rec = old?.activated_on
        ? { ...old, note: (d.note || '').trim() || null }
        : {
            id: d.editId || uid(),
            paid_on: d.date,
            type_id: d.type,
            sessions_count: +d.sessions,
            amount: String(d.amount).trim() === '' ? null : +d.amount,
            note: (d.note || '').trim() || null,
            activated_on: old?.activated_on ?? null,
          };
      S.paySaving = true;
      S.payError = null;
      render();
      const err = await payRequest(() => savePayment(rec));
      S.paySaving = false;
      if (err) {
        if (S.route.name === 'addpay') {
          S.payError = err;
          render();
        }
        return;
      }
      if (old) Object.assign(old, rec);
      else payments.push(rec);
      if (S.route.name !== 'addpay') return;
      if (old) {
        toast('Оплату збережено');
        go('paydetail', { id: rec.id });
      } else go('paysuccess', { id: rec.id });
    },
    google: async () => {
      try {
        await signInWithGoogle();
      } catch (err) {
        showLogin(err.message);
      }
    },
    lang: () => toast(v === 'en' ? SOON : 'Мова: українська'),
    theme: () => toast(v === 'light' ? SOON : 'Тема: темна'),
    logout: async () => {
      if (!USE_SUPABASE) {
        render();
        toast('Це демо: вхід не потрібен');
        return;
      }
      await signOut();
      data = [];
      payments = [];
      showLogin();
    },
  };
  if (actions[a]) actions[a]();
});
function payField(t) {
  const f = t.getAttribute('data-pf');
  if (!f || !S.pdraft) return false;
  S.pdraft[f] = t.value;
  if (t.tagName === 'SELECT' || f === 'date') {
    S.payError = null;
    render();
  } else syncPay(f);
  return true;
}
app.addEventListener('change', (ev) => {
  if (ev.target.getAttribute('data-pf') && S.pdraft) {
    payField(ev.target);
    return;
  }
  const t = ev.target;
  const a = t.getAttribute('data-act');
  if (a === 'group') {
    S.group = t.value;
    render();
  } else if (a === 'hgroup') {
    S.hist.group = t.value;
    render();
  } else if (t.getAttribute('data-f')) {
    S.draft[t.getAttribute('data-f')] = t.value;
    if (t.getAttribute('data-rerender')) {
      S.draft.errors = {};
      render();
    } else syncBtn();
  } else if (t.getAttribute('data-ef')) {
    S.exf[t.getAttribute('data-ef')] = t.value;
    S.exf.err = {};
    render();
  }
});
app.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.getAttribute('data-pf') && t.tagName !== 'SELECT' && t.getAttribute('data-pf') !== 'date') {
    payField(t);
    return;
  }
  if (t.getAttribute('data-f') && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) {
    S.draft[t.getAttribute('data-f')] = t.value;
    syncBtn();
  } else if (t.hasAttribute('data-s')) {
    S.exf.sets[+t.getAttribute('data-s')][t.getAttribute('data-k')] = t.value;
    syncBtn();
  }
});
// Esc закриває меню, підтвердження й редагування коментаря
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape') return;
  if (S.confirmDel) {
    S.confirmDel = false;
    S.focusSel = S.retSel || null;
    render();
  } else if (S.confirmLoss) {
    S.confirmLoss = false;
    S.focusSel = '[data-act="save"]';
    render();
  } else if (S.editCm) {
    S.editCm = false;
    S.focusSel = '[data-act="cmedit"]';
    render();
  }
});
// свайп по блоку тижня
let x0 = null;
app.addEventListener(
  'touchstart',
  (e) => {
    x0 = e.target.closest('#weektile') ? e.touches[0].clientX : null;
  },
  { passive: true },
);
app.addEventListener(
  'touchend',
  (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (Math.abs(dx) < 40) return;
    if (dx > 0) S.weekOff--;
    else if (S.weekOff < 0) S.weekOff++;
    render();
  },
  { passive: true },
);

// ---------- збереження в базі ----------
// Зміна спершу показується на екрані, потім іде в базу. Якщо база відмовила, перечитуємо дані з неї.
let queue = Promise.resolve();
function persist(w) {
  if (!USE_SUPABASE) return;
  const copy = JSON.parse(JSON.stringify(w));
  queue = queue.then(() => saveActivity(copy)).catch(onSaveError);
}
// Зрозуміле повідомлення замість технічної помилки бази. Наші правила в базі пишуть українською, їх показуємо як є.
function friendly(err) {
  const m = String(err?.message ?? '');
  if (/violates|constraint|policy|row-level|duplicate|syntax|permission|JWT/i.test(m))
    return 'Не вдалося зберегти. Перевір дані й спробуй ще раз.';
  if (/[а-щьюяіїєґ]/i.test(m)) return m;
  if (/fetch|network|load failed/i.test(m)) return "Немає зв'язку із сервером. Перевір інтернет і спробуй ще раз.";
  return 'Не вдалося зберегти. Спробуй ще раз.';
}
// Виконує запит до бази після попередніх збережень. Повертає null при успіху або текст помилки.
async function payRequest(fn) {
  if (!USE_SUPABASE) {
    await fn();
    return null;
  }
  await queue;
  try {
    await fn();
    return null;
  } catch (err) {
    console.error(err);
    return friendly(err);
  }
}
function remove(id) {
  if (!USE_SUPABASE) return;
  queue = queue.then(() => deleteActivity(id)).catch(onSaveError);
}
async function onSaveError(err) {
  console.error(err);
  toast(friendly(err));
  try {
    data = (await getActivities(undefined, catalog)).map((a) => ({ ...a, exercises: a.exercises ?? undefined }));
    payments = await getPayments();
    sortData();
    if (S.route.name === 'workout' && !byId(S.route.id)) S.route = { name: 'home' };
    render();
  } catch (e) {
    console.error(e);
  }
}

// ---------- вхід ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LOGO =
  '<svg width="44" height="44" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 14v20M33.5 14v20M8 19v10M40 19v10M14.5 24h19"/><path d="M8 24H5M40 24h3"/></svg>';
// Основний вхід лише через Google. Форма пошти й пароля прихована і потрібна для автотестів: /?login=email
const EMAIL_LOGIN = new URLSearchParams(location.search).get('login') === 'email';
function showLogin(msg = '') {
  const head = `<div class="logo">${LOGO}</div><h1>N-Gym</h1><div class="sub">Журнал тренувань</div>`;
  const googleBtn = '<button class="cta login-btn" type="button" data-act="google">Увійти через Google</button>';
  if (!EMAIL_LOGIN) {
    app.innerHTML = `<div id="login" class="login">${head}
    <div class="errbox" id="lerr" role="alert" ${msg ? '' : 'hidden'}>${msg ? `${sr('Помилка: ')}${esc(msg)}` : ''}</div>
    ${googleBtn}</div>`;
    return;
  }
  app.innerHTML = `<form id="login" class="login" autocomplete="on" novalidate>
    ${head}
    <label class="lb" for="em" style="margin-top:0">Пошта</label>
    <input class="inp" id="em" type="email" name="email" autocomplete="username" inputmode="email" placeholder="name@email.com" aria-required="true" aria-describedby="emerr">
    <div class="errm" id="emerr" aria-live="polite" hidden><span class="sr">Помилка: </span>Невірний формат пошти: потрібна @ і крапка в домені</div>
    <label class="lb" for="pw">Пароль</label>
    <div class="pwwrap"><input class="inp${msg ? ' err' : ''}" id="pw" type="password" name="password" autocomplete="current-password" placeholder="••••••••" aria-required="true" aria-describedby="lerr"${msg ? ' aria-invalid="true"' : ''}><button type="button" class="show" id="showpw" aria-controls="pw">Показати</button></div>
    <div class="errbox" id="lerr" role="alert" ${msg ? '' : 'hidden'}>${msg ? `${sr('Помилка: ')}${esc(msg)}` : ''}</div>
    <button class="cta login-btn" type="submit" id="lbtn" disabled>Увійти</button>
    <div class="or" aria-hidden="true"><span>або</span></div>
    ${googleBtn.replace('cta login-btn', 'cta sec login-btn')}</form>`;
}
function loginState() {
  const em = document.getElementById('em');
  const pw = document.getElementById('pw');
  if (!em || !pw) return;
  const v = em.value.trim();
  const bad = v !== '' && !EMAIL_RE.test(v);
  em.classList.toggle('err', bad);
  if (bad) em.setAttribute('aria-invalid', 'true');
  else em.removeAttribute('aria-invalid');
  document.getElementById('emerr').hidden = !bad;
  document.getElementById('lbtn').disabled = !(v && !bad && pw.value);
}
app.addEventListener('input', (ev) => {
  if (ev.target.id === 'em' || ev.target.id === 'pw') {
    const e = document.getElementById('lerr');
    if (e) {
      e.hidden = true;
      e.textContent = '';
    }
    document.getElementById('pw').classList.remove('err');
    document.getElementById('pw').removeAttribute('aria-invalid');
    loginState();
  }
});
app.addEventListener('click', (ev) => {
  if (ev.target.id !== 'showpw') return;
  const pw = document.getElementById('pw');
  const show = pw.type === 'password';
  pw.type = show ? 'text' : 'password';
  ev.target.textContent = show ? 'Сховати' : 'Показати';
  ev.target.setAttribute('aria-pressed', String(show));
});
app.addEventListener('submit', async (ev) => {
  if (ev.target.id !== 'login') return;
  ev.preventDefault();
  const email = document.getElementById('em').value.trim();
  if (!EMAIL_RE.test(email)) {
    loginState();
    return;
  }
  const btn = document.getElementById('lbtn');
  btn.disabled = true;
  btn.textContent = 'Входжу…';
  try {
    const user = await signIn(email, document.getElementById('pw').value);
    S.email = user?.email || '';
    app.innerHTML = '<p role="status" style="padding:24px;color:#8d989f">Завантаження…</p>';
    await loadAll();
  } catch (err) {
    const pwVal = document.getElementById('pw').value;
    showLogin(/invalid|credentials|password|Невірна/i.test(err.message) ? 'Невірна пошта або пароль. Спробуй ще раз.' : err.message);
    document.getElementById('pw').classList.add('err');
    document.getElementById('pw').setAttribute('aria-invalid', 'true');
    document.getElementById('em').value = email;
    document.getElementById('pw').value = pwVal;
    loginState();
    document.getElementById('pw').focus();
  }
});

// ---------- старт ----------
async function loadAll() {
  catalog = await getCatalog();
  const [profile, activities] = await Promise.all([getProfile(), getActivities(undefined, catalog)]);
  S.profile = profile;
  payments = await getPayments();
  data = activities.map((a) => ({ ...a, exercises: a.exercises ?? undefined }));
  types = new Map(catalog.activity_types.map((t) => [t.id, t]));
  TODAY = todayInTz(profile.timezone);
  const t = parse(TODAY);
  S.hist.y = t.getFullYear();
  S.hist.m = t.getMonth();
  S.route = { name: 'home' };
  sortData();
  render();
}
async function start() {
  try {
    const sess = await getSession();
    if (!sess) {
      // Якщо Google/Supabase повернув помилку (наприклад, пошти немає серед запрошених), покажемо її.
      const q = new URLSearchParams(location.hash.slice(1) || location.search);
      const oauthErr = q.get('error_description');
      if (oauthErr) history.replaceState(null, '', location.pathname);
      showLogin(oauthErr ? 'Не вдалося увійти через Google: ця пошта не запрошена або вхід скасовано.' : '');
      return;
    }
    S.email = sess.email || '';
    await loadAll();
  } catch (err) {
    console.error(err);
    app.innerHTML = `<p class="err" role="alert" style="padding:24px">Не вдалося завантажити дані: ${esc(err.message)}</p>`;
  }
}
start();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker не запустився', err));
}
