// N-Gym: екрани й перехід між ними. Дані беремо лише через lib/data.js.
// З налаштованим Supabase (config.js) зміни зберігаються в базі після входу.
// Без нього це демо: зміни живуть лише в пам'яті сторінки.

import { USE_SUPABASE, getCatalog, getProfile, getActivities, getSession, signIn, signOut, saveActivity, deleteActivity } from './lib/data.js';
import { STATS_GROUPS, STATS_GROUP_LABELS, LIMITS } from './lib/constants.js';
import { todayInTz } from './lib/dates.js';
import { lastResultForExercise } from './lib/stats.js';

const app = document.getElementById('app');

const MONTHS = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
const MONTHS_GEN = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
const WD = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const WD_MON = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
const PERIODS = [['week', 'Тиждень'], ['month', 'Місяць'], ['quarter', '3 міс'], ['year', 'Рік']];
const ICON_EDIT = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>';
const SAVE_NOTE = USE_SUPABASE ? '' : 'Поки без бази: зміни зберігаються лише на цій сторінці і зникнуть після оновлення.';
const noteHtml = () => (SAVE_NOTE ? `${noteHtml()}` : '');
const SAVED = USE_SUPABASE ? 'Збережено' : 'Збережено на цій сторінці';

let catalog;
let data = []; // активності користувача у форматі lib/data.js
let TODAY;
let types = new Map();

const S = {
  route: { name: 'home' }, back: 'home',
  period: 'year', group: '', menu: false, weekOff: 0,
  hist: { day: '', group: '', y: 0, m: 0 },
  draft: null, exf: null, editCm: false, confirmDel: false, confirmLoss: false,
};

// ---------- допоміжне ----------
const p2 = (n) => (n < 10 ? '0' : '') + n;
const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const parse = (s) => { const a = s.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const typeOf = (id) => types.get(id);
const kindOf = (a) => typeOf(a.type_id).kind;
const groupOf = (a) => typeOf(a.type_id).stats_group;
const fmtLong = (s) => { const d = parse(s); return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`; };
const byId = (id) => data.find((w) => w.id === id);
const uid = () => (crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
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
  S.menu = false; S.editCm = false; S.confirmDel = false; S.confirmLoss = false;
  render(); window.scrollTo(0, 0);
}
function toast(t) {
  const el = document.getElementById('toast');
  el.textContent = t; el.className = 'show';
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.className = ''; }, 2200);
}

function periodStart(p) {
  const n = new Date();
  if (p === 'week') { const k = (n.getDay() + 6) % 7; return iso(new Date(n.getFullYear(), n.getMonth(), n.getDate() - k)); }
  if (p === 'month') return iso(new Date(n.getFullYear(), n.getMonth(), 1));
  if (p === 'quarter') return iso(new Date(n.getFullYear(), n.getMonth() - 2, 1));
  return iso(new Date(n.getFullYear(), 0, 1));
}
function summary(w) {
  const k = kindOf(w);
  if (k === 'strength') return w.exercises.length ? `${w.exercises.length} вправ` : 'без вправ, не враховано';
  if (k === 'cardio') return `${w.cardio_kind_id ? `${cardioName(w.cardio_kind_id)} · ` : ''}${w.duration_min ? `${w.duration_min} хв` : ''}`;
  if (k === 'timed') return `${w.duration_min ? `${w.duration_min} хв` : ''}${w.distance_m != null ? ` · ${w.distance_m} м` : ''}`;
  return 'візит';
}

// ---------- екрани ----------
function header(tab) {
  const tabs = [['home', 'Головна'], ['history', 'Історія'], ['settings', 'Налаштування']];
  return `<div class="top"><h1>N-Gym</h1><button class="av${S.menu ? ' open' : ''}" data-act="menu" aria-label="Акаунт">${esc((S.profile?.display_name || 'Н').slice(0, 1))}</button>${
    S.menu ? `<div class="menu"><div class="nm"><b>${esc(S.profile?.display_name || '')}</b></div>
      <button class="row" data-act="profile">Профіль<span class="m">›</span></button>
      <button class="row out" data-act="logout">Вийти</button></div>` : ''}</div>
    <div class="tabs">${tabs.map((t) => `<button class="${t[0] === tab ? 'on' : ''}" data-act="tab" data-v="${t[0]}">${t[1]}</button>`).join('')}</div>`;
}
function groupSelect(val, act) {
  return `<select class="sel" data-act="${act}" style="margin-bottom:10px" aria-label="Тип"><option value="">Усі типи</option>${
    STATS_GROUPS.map((g) => `<option value="${g}"${val === g ? ' selected' : ''}>${STATS_GROUP_LABELS[g]}</option>`).join('')}</select>`;
}

function viewHome() {
  const g = S.group;
  const start = periodStart(S.period);
  const inP = data.filter((w) => w.date >= start && w.date <= TODAY && counted(w) && inGroup(w, g));
  const n0 = new Date(); const k0 = (n0.getDay() + 6) % 7;
  const ws = new Date(n0.getFullYear(), n0.getMonth(), n0.getDate() - k0 + S.weekOff * 7);
  const we = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + 6);
  const wkStart = iso(ws); const wkEnd = iso(we);
  const inW = data.filter((w) => w.date >= wkStart && w.date <= wkEnd && counted(w) && inGroup(w, g));
  const lbl = { week: 'за тиждень', month: 'за місяць', quarter: 'за 3 місяці', year: 'за рік' }[S.period];
  const days = WD_MON.map((d, i) => {
    const dt = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + i);
    const di = iso(dt);
    const on = inW.some((w) => w.date === di);
    return `<div><div class="m">${d}</div><div class="dot${on ? ' on' : ''}"></div><div class="m" style="margin-top:4px">${dt.getDate()}</div></div>`;
  }).join('');
  const rng = ws.getMonth() === we.getMonth()
    ? `${ws.getDate()}–${we.getDate()} ${MONTHS_GEN[we.getMonth()]}`
    : `${ws.getDate()} ${MONTHS_GEN[ws.getMonth()].slice(0, 3)} – ${we.getDate()} ${MONTHS_GEN[we.getMonth()].slice(0, 3)}`;
  const wlbl = S.weekOff === 0 ? 'Цей тиждень' : 'Тиждень';
  const cnt = {};
  inP.forEach((w) => { cnt[groupOf(w)] = (cnt[groupOf(w)] || 0) + 1; });
  const top = STATS_GROUPS.filter((x) => cnt[x]).sort((a, b) => cnt[b] - cnt[a]);
  const typeTiles = top.length
    ? `<div class="tg">${top.map((x) => `<div class="tc"><b>${cnt[x]}</b><span>${STATS_GROUP_LABELS[x]}</span></div>`).join('')}</div>`
    : '<div class="empty">Поки немає тренувань</div>';
  const last = data.slice(0, 3).map((w) => {
    const d = parse(w.date);
    return `<button class="li" data-act="open" data-id="${w.id}"><span>${d.getDate()}.${p2(d.getMonth() + 1)} · ${esc(typeOf(w.type_id).name_uk)}</span><span class="m">${esc(summary(w))}</span></button>`;
  }).join('');
  return `${header('home')}
    <div class="pills">${PERIODS.map((p) => `<button class="${S.period === p[0] ? 'on' : ''}" data-act="period" data-v="${p[0]}">${p[1]}</button>`).join('')}</div>
    ${groupSelect(g, 'group')}
    <div class="row2"><div class="tile"><div class="big">${inP.length}</div><div class="m">${lbl}</div></div><div class="tile"><div class="big">${inW.length}</div><div class="m">${S.weekOff === 0 ? 'за цей тиждень' : 'за обраний тиждень'}</div></div></div>
    <div class="tile" id="weektile"><div class="wh"><button data-act="wprev" aria-label="Попередній тиждень">‹</button><span style="font-size:14px">${wlbl}</span><span class="m" style="flex:1;text-align:right;margin-right:6px">${rng}</span><button data-act="wnext" aria-label="Наступний тиждень"${S.weekOff >= 0 ? ' disabled' : ''}>›</button></div><div class="wk">${days}</div></div>
    <div class="tile"><div class="m">За типами</div>${typeTiles}</div>
    <div class="tile"><div class="m">Останні активності</div>${last || '<div class="empty">Тренувань поки немає</div>'}</div>
    <button class="cta" data-act="new">Додати тренування</button>`;
}

function viewHistory() {
  const h = S.hist;
  const first = new Date(h.y, h.m, 1);
  const dim = new Date(h.y, h.m + 1, 0).getDate();
  const off = (first.getDay() + 6) % 7;
  const prefix = `${h.y}-${p2(h.m + 1)}-`;
  let list = data.filter((w) => w.date.indexOf(prefix) === 0 && inGroup(w, h.group));
  const has = {}; const cntd = {};
  list.forEach((w) => { has[w.date] = w.id; cntd[w.date] = (cntd[w.date] || 0) + 1; });
  if (h.day && h.day.indexOf(prefix) === 0) list = list.filter((w) => w.date === h.day); else h.day = '';
  let cells = '<div></div>'.repeat(off);
  for (let d = 1; d <= dim; d++) {
    const key = prefix + p2(d);
    const act = has[key] ? (cntd[key] > 1 ? `data-act="day" data-v="${key}"` : `data-act="open" data-id="${has[key]}"`) : '';
    cells += `<i class="${has[key] ? 'w' : ''}${h.day === key ? ' sel' : ''}" ${act}>${d}</i>`;
  }
  const rows = list.length ? list.map((w) => {
    const dd = parse(w.date);
    return `<button class="rw" data-act="open" data-id="${w.id}"><span class="d">${dd.getDate()} ${MONTHS_GEN[dd.getMonth()].slice(0, 3)}</span><span class="w">${WD[dd.getDay()]}</span><span class="t">${esc(typeOf(w.type_id).name_uk)}</span><span class="s">${esc(summary(w))} ›</span></button>`;
  }).join('') : '<div class="empty">Тренувань за цей місяць немає</div>';
  return `${header('history')}${groupSelect(h.group, 'hgroup')}
    <div class="mh"><button data-act="mprev" aria-label="Попередній місяць">‹</button><span>${MONTHS[h.m]} ${h.y}</span><button data-act="mnext" aria-label="Наступний місяць">›</button></div>
    <div class="cal">${WD_MON.map((x) => `<div>${x}</div>`).join('')}${cells}</div>
    ${h.day ? `<div class="pills" style="margin-top:12px"><button class="on" data-act="dayoff">${fmtLong(h.day).slice(0, -5)} ✕</button></div>` : ''}
    <div class="hist">${rows}</div>
    <button class="cta" data-act="new">Додати тренування</button>`;
}

function viewSettings() {
  return `${header('settings')}
    <div class="tile"><div style="display:flex;justify-content:space-between"><span>Мова</span><span class="m">Українська</span></div></div>
    <div class="tile"><div style="display:flex;justify-content:space-between"><span>Тема</span><span class="m">Темна (світла згодом)</span></div></div>
    <div class="empty">Налаштування поза MVP, тут лише місце під них.</div>`;
}

const fieldErr = (k) => (S.draft.errors[k] ? `<div class="errm">${S.draft.errors[k]}</div>` : '');
function viewAdd() {
  const d = S.draft; const ty = d.type ? typeOf(d.type) : null; const e = d.errors;
  const activeTypes = catalog.activity_types.filter((t) => t.is_active || t.id === d.type);
  let html = `<div class="hd"><button data-act="cancel" aria-label="Назад">←</button><b>${d.editId ? 'Редагувати тренування' : 'Додати тренування'}</b><span></span></div>`;
  html += `<div class="lb" style="margin-top:6px">Дата</div><input class="inp${e.date ? ' err' : ''}" type="date" data-f="date" value="${d.date}" max="${TODAY}">${fieldErr('date')}`;
  html += `<div class="lb">Тип тренування</div><select class="sel${e.type ? ' err' : ''}" data-f="type" data-rerender="1"><option value="">Оберіть тип</option>${
    activeTypes.map((t) => `<option value="${t.id}"${d.type === t.id ? ' selected' : ''}>${esc(t.name_uk)}</option>`).join('')}</select>${fieldErr('type')}`;
  if (ty && ty.kind === 'cardio') {
    html += `<div class="lb">Вид кардіо <span class="req">*</span></div><select class="sel${e.ck ? ' err' : ''}" data-f="ck"><option value="">Оберіть вид</option>${
      catalog.cardio_kinds.filter((c) => c.is_active || c.id === d.ck).map((c) => `<option value="${c.id}"${d.ck === c.id ? ' selected' : ''}>${esc(c.name_uk)}</option>`).join('')}</select>${fieldErr('ck')}`;
  }
  if (ty && (ty.kind === 'cardio' || ty.kind === 'timed')) {
    html += `<div class="lb">Тривалість, хв <span class="req">*</span></div><input class="inp${e.duration ? ' err' : ''}" type="number" inputmode="numeric" min="${LIMITS.durationMin}" max="${LIMITS.durationMax}" step="1" data-f="duration" value="${esc(d.duration)}" placeholder="наприклад 45">${fieldErr('duration')}`;
  }
  if (ty && ty.has_distance) {
    html += `<div class="lb">Метри <span class="m">(необов'язково, можна дописати після плавання)</span></div><input class="inp${e.meters ? ' err' : ''}" type="number" inputmode="numeric" min="${LIMITS.distanceMin}" max="${LIMITS.distanceMax}" step="1" data-f="meters" value="${esc(d.meters)}" placeholder="наприклад 500">${fieldErr('meters')}`;
  }
  if (d.editId) html += `<div class="lb">Коментар <span class="m">(необов'язково)</span></div><textarea class="inp" maxlength="${LIMITS.commentMax}" rows="3" data-f="comment" placeholder="Коментар до тренування">${esc(d.comment || '')}</textarea>`;
  if (d.editId) {
    html += S.confirmDel
      ? '<div class="confirm" style="margin-top:20px">Ви впевнені, що хочете видалити тренування? Цю дію не можна скасувати.<div class="b"><button data-act="delno">Ні</button><button class="yes" data-act="delyes">Так, видалити</button></div></div>'
      : '<button class="delbtn" data-act="del">Видалити тренування</button>';
  }
  if (S.confirmLoss) html += '<div class="confirm" style="margin-top:20px">Усі вправи цього тренування буде видалено, бо новий тип їх не має. Продовжити?<div class="b"><button data-act="lossno">Ні</button><button class="yes" data-act="lossyes">Так, змінити</button></div></div>';
  html += `${noteHtml()}<div style="height:20px"></div>`;
  return `${html}<button class="cta" id="mainbtn"${draftOk() ? '' : ' disabled'} data-act="save">${d.editId ? 'Зберегти' : 'Додати'}</button>`;
}

function viewSuccess() {
  const w = byId(S.route.id); const ty = typeOf(w.type_id);
  return `<div class="ok"><div class="c">✓</div><b>Тренування додано</b><div class="sm">${esc(ty.name_uk)}<br>${fmtLong(w.date)}${summary(w) && ty.kind !== 'strength' ? ` · ${esc(summary(w))}` : ''}</div></div>
    ${noteHtml()}
    <button class="cta stack" data-act="open" data-id="${w.id}">Перейти до тренування</button><button class="cta sec" data-act="home">На головну</button>`;
}

const drow = (l, v) => `<div class="dr"><span class="m">${l}</span><span>${v}</span></div>`;
function viewWorkout() {
  const w = byId(S.route.id);
  if (!w) return `${header('home')}<div class="empty">Тренування не знайдено</div>`;
  const ty = typeOf(w.type_id); const dd = parse(w.date); const strength = ty.kind === 'strength';
  let html = `<div class="hd"><button data-act="backto" aria-label="Назад">←</button><b>${esc(ty.name_uk)}</b><button class="r ic" data-act="editw" aria-label="Редагувати">${ICON_EDIT}</button></div>`;
  let rows = drow('Дата', `${dd.getDate()} ${MONTHS_GEN[dd.getMonth()]} ${dd.getFullYear()}, ${WD[dd.getDay()]}`);
  if (ty.kind === 'cardio' && w.cardio_kind_id) rows += drow('Вид', esc(cardioName(w.cardio_kind_id)));
  if (w.duration_min) rows += drow('Тривалість', `${w.duration_min} хв`);
  if (ty.has_distance) rows += drow('Метри', w.distance_m != null ? `${w.distance_m} м` : '<span class="m">не вказано</span>');
  if (S.editCm) {
    rows += `<div class="dr col"><span class="m">Коментар</span><textarea class="inp" id="cmt" maxlength="${LIMITS.commentMax}" rows="3" placeholder="Коментар до тренування">${esc(w.comment || '')}</textarea><div style="display:flex;gap:8px;margin-top:8px"><button class="mini" data-act="cmcancel">Скасувати</button><button class="mini pri" data-act="cmsave">Зберегти</button></div></div>`;
  } else {
    rows += `<button class="dr cmb" data-act="cmedit"><span class="m">Коментар</span><span class="${w.comment ? '' : 'addtx'}">${w.comment ? esc(w.comment) : '+ Додати'}</span></button>`;
  }
  html += `<div class="tile dtl">${rows}</div>`;
  if (strength) {
    html += '<div class="lb" style="margin-top:4px">Вправи</div>';
    html += w.exercises.length ? w.exercises.map((x, xi) => `<button class="card" data-act="exedit" data-i="${xi}"><b style="font-size:15px">${esc(exName(x.exercise_id))}</b>${
      x.sets.map((s, i) => `<div class="sr"><span>${i + 1} підхід</span><span>${s.weight != null ? `${s.weight} кг × ${s.reps}` : `${s.reps} повт.`}</span></div>`).join('')}</button>`).join('')
      : '<div class="empty">Вправ ще немає</div>';
    html += '<div style="height:70px"></div><button class="cta" data-act="exnew">+ Додати вправу</button>';
  }
  return html;
}

function viewExForm() {
  const f = S.exf;
  let html = `<div class="hd"><button data-act="exback" aria-label="Назад">←</button><b>${f.index != null ? 'Вправа' : 'Додати вправу'}</b><span></span></div>`;
  html += `<div class="lb" style="margin-top:6px">Вправа</div><select class="sel${f.err.name ? ' err' : ''}" data-ef="name"><option value="">Оберіть вправу</option>${
    catalog.exercises.filter((x) => x.is_active || x.id === f.name).map((x) => `<option value="${x.id}"${f.name === x.id ? ' selected' : ''}>${esc(x.name_uk)}</option>`).join('')}</select>${f.err.name ? `<div class="errm">${f.err.name}</div>` : ''}`;
  if (f.name) {
    const last = lastResultForExercise(data.filter((w) => w.id !== S.route.id), f.name);
    if (last) html += `<div class="hint">Минулого разу (${fmtLong(last.date)}): ${last.sets.map((s) => (s.weight != null ? `${s.weight}×${s.reps}` : `${s.reps} повт.`)).join(', ')}</div>`;
  }
  html += '<div class="lb">Підходи</div>';
  html += f.sets.map((s, i) => `<div class="setrow"><span class="n">${i + 1}</span><div class="u"><input class="inp" type="number" inputmode="numeric" min="${LIMITS.weightMin}" max="${LIMITS.weightMax}" step="1" placeholder="вага" data-s="${i}" data-k="w" value="${esc(s.w)}"><span>кг</span></div>`
    + `<div class="u"><input class="inp${f.err[`r${i}`] ? ' err' : ''}" type="number" inputmode="numeric" min="${LIMITS.repsMin}" max="${LIMITS.repsMax}" step="1" placeholder="повтори" data-s="${i}" data-k="r" value="${esc(s.r)}"><span>повт.</span></div>`
    + `${f.sets.length > 1 ? `<button class="x" data-act="rmset" data-i="${i}" aria-label="Прибрати підхід">✕</button>` : ''}</div>`).join('');
  html += '<button class="add" data-act="addset">+ Додати підхід</button><div class="m">Вагу можна лишити порожньою (наприклад підтягування).</div>';
  if (f.index != null) html += '<button class="danger" data-act="exdel">Видалити вправу</button>';
  return `${html}${noteHtml()}<div style="height:70px"></div><button class="cta" id="mainbtn"${exOk() ? '' : ' disabled'} data-act="exsave">Зберегти вправу</button>`;
}

function render() {
  const r = S.route.name;
  const views = { home: viewHome, history: viewHistory, settings: viewSettings, add: viewAdd, success: viewSuccess, workout: viewWorkout, exform: viewExForm };
  app.innerHTML = (views[r] || viewHome)();
}

// ---------- форми ----------
function newDraft(w) {
  S.draft = w
    ? { editId: w.id, date: w.date, type: w.type_id, duration: w.duration_min ?? '', meters: w.distance_m ?? '', ck: w.cardio_kind_id ?? '', comment: w.comment ?? '', errors: {} }
    : { date: TODAY, type: '', duration: '', meters: '', ck: '', errors: {} };
}
const isPosInt = (v) => v !== '' && Number.isInteger(+v) && +v > 0;
function draftOk() {
  const d = S.draft; const ty = d.type ? typeOf(d.type) : null;
  if (!d.date || d.date > TODAY || !ty) return false;
  if (ty.kind === 'cardio' && !d.ck) return false;
  if ((ty.kind === 'cardio' || ty.kind === 'timed') && !(isPosInt(d.duration) && +d.duration <= LIMITS.durationMax)) return false;
  if (ty.has_distance && d.meters !== '' && !(isPosInt(d.meters) && +d.meters <= LIMITS.distanceMax)) return false;
  return true;
}
function setOk(s) {
  const r = +s.r; const w = s.w === '' ? null : +s.w;
  return s.r !== '' && Number.isInteger(r) && r >= LIMITS.repsMin && r <= LIMITS.repsMax
    && (w === null || (Number.isInteger(w) && w >= LIMITS.weightMin && w <= LIMITS.weightMax));
}
const exOk = () => !!S.exf.name && S.exf.sets.length > 0 && S.exf.sets.every(setOk);
function syncBtn() {
  const b = document.getElementById('mainbtn'); if (!b) return;
  b.disabled = S.route.name === 'add' ? !draftOk() : S.route.name === 'exform' ? !exOk() : false;
}
function saveDraft() {
  const d = S.draft; const ty = d.type ? typeOf(d.type) : null;
  if (!draftOk()) {
    const e = {};
    if (!d.date) e.date = 'Оберіть дату'; else if (d.date > TODAY) e.date = 'Дата не може бути в майбутньому';
    if (!ty) e.type = 'Оберіть тип тренування';
    if (ty && ty.kind === 'cardio' && !d.ck) e.ck = 'Оберіть вид кардіо';
    if (ty && (ty.kind === 'cardio' || ty.kind === 'timed') && !isPosInt(d.duration)) e.duration = 'Вкажіть тривалість у хвилинах (ціле число)';
    d.errors = e; render(); return;
  }
  const old = d.editId ? byId(d.editId) : null;
  if (old && kindOf(old) === 'strength' && (old.exercises ?? []).length && ty.kind !== 'strength' && !d.okLoss) { S.confirmLoss = true; render(); return; }
  let w;
  if (old) { w = old; w.comment = (d.comment || '').trim(); } else { w = { id: uid(), user_id: S.profile?.id ?? 'nazar', comment: '' }; data.push(w); }
  w.date = d.date; w.type_id = d.type;
  delete w.duration_min; delete w.distance_m; delete w.cardio_kind_id;
  if (ty.kind === 'cardio' || ty.kind === 'timed') w.duration_min = +d.duration;
  if (ty.has_distance && d.meters !== '') w.distance_m = +d.meters;
  if (ty.kind === 'cardio') w.cardio_kind_id = d.ck;
  if (ty.kind === 'strength') w.exercises = w.exercises ?? []; else delete w.exercises;
  if (!w.comment) delete w.comment;
  sortData();
  persist(w);
  if (old) { toast(SAVED); go('workout', { id: w.id }); } else go('success', { id: w.id });
}
function openExForm(wid, index) {
  const w = byId(wid); const x = index != null ? w.exercises[index] : null;
  S.exf = x
    ? { index, name: x.exercise_id, sets: x.sets.map((s) => ({ w: s.weight != null ? String(s.weight) : '', r: String(s.reps) })), err: {} }
    : { index: null, name: '', sets: [{ w: '', r: '' }], err: {} };
  go('exform', { id: wid });
}
function saveEx() {
  const f = S.exf; const w = byId(S.route.id); const err = {};
  if (!f.name) err.name = 'Оберіть вправу';
  f.sets.forEach((s, i) => { if (!setOk(s)) err[`r${i}`] = true; });
  if (Object.keys(err).some((k) => k !== 'name')) err.name = err.name || `Повтори: ціле число від ${LIMITS.repsMin}. Вага: ціле число від ${LIMITS.weightMin} або порожньо`;
  f.err = err;
  if (Object.keys(err).length) { render(); return; }
  const sets = f.sets.map((s) => (s.w === '' ? { reps: +s.r } : { reps: +s.r, weight: +s.w }));
  if (f.index != null) w.exercises[f.index] = { exercise_id: f.name, sets }; else w.exercises.push({ exercise_id: f.name, sets });
  persist(w);
  toast(SAVED); go('workout', { id: w.id });
}

// ---------- події ----------
app.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-act]');
  if (!t) { if (S.menu) { S.menu = false; render(); } return; }
  if (t.tagName === 'SELECT') return;
  const a = t.getAttribute('data-act'); const v = t.getAttribute('data-v'); const id = t.getAttribute('data-id');
  const actions = {
    menu: () => { S.menu = !S.menu; render(); },
    tab: () => go(v),
    home: () => go('home'),
    period: () => { S.period = v; render(); },
    new: () => { S.back = S.route.name === 'history' ? 'history' : 'home'; newDraft(); go('add'); },
    cancel: () => { if (S.draft && S.draft.editId) go('workout', { id: S.draft.editId }); else go(S.back === 'history' ? 'history' : 'home'); },
    save: saveDraft,
    open: () => go('workout', { id }),
    backto: () => go(S.back),
    editw: () => { newDraft(byId(S.route.id)); go('add'); },
    wprev: () => { S.weekOff--; render(); },
    wnext: () => { if (S.weekOff < 0) S.weekOff++; render(); },
    day: () => { S.hist.day = v; render(); },
    dayoff: () => { S.hist.day = ''; render(); },
    mprev: () => { S.hist.day = ''; S.hist.m--; if (S.hist.m < 0) { S.hist.m = 11; S.hist.y--; } render(); },
    mnext: () => { S.hist.day = ''; S.hist.m++; if (S.hist.m > 11) { S.hist.m = 0; S.hist.y++; } render(); },
    cmedit: () => { S.editCm = true; render(); document.getElementById('cmt')?.focus(); },
    cmcancel: () => { S.editCm = false; render(); },
    cmsave: () => { const w = byId(S.route.id); w.comment = document.getElementById('cmt').value.trim(); S.editCm = false; persist(w); toast(USE_SUPABASE ? 'Коментар збережено' : 'Коментар збережено на цій сторінці'); render(); },
    lossno: () => { S.confirmLoss = false; render(); },
    lossyes: () => { S.draft.okLoss = true; S.confirmLoss = false; saveDraft(); },
    del: () => { S.confirmDel = true; render(); },
    delno: () => { S.confirmDel = false; render(); },
    delyes: () => { const id0 = S.draft.editId; data = data.filter((w) => w.id !== id0); remove(id0); toast(USE_SUPABASE ? 'Тренування видалено' : 'Тренування видалено на цій сторінці'); go(S.back); },
    exnew: () => openExForm(S.route.id, null),
    exedit: () => openExForm(S.route.id, +t.getAttribute('data-i')),
    exback: () => go('workout', { id: S.route.id }),
    addset: () => { S.exf.sets.push({ w: '', r: '' }); render(); },
    rmset: () => { S.exf.sets.splice(+t.getAttribute('data-i'), 1); render(); },
    exsave: saveEx,
    exdel: () => { const w = byId(S.route.id); w.exercises.splice(S.exf.index, 1); persist(w); toast(USE_SUPABASE ? 'Вправу видалено' : 'Вправу видалено на цій сторінці'); go('workout', { id: S.route.id }); },
    profile: () => { S.menu = false; render(); toast('Профіль: буде на наступному етапі'); },
    logout: async () => { S.menu = false; if (!USE_SUPABASE) { render(); toast('Це демо: вхід не потрібен'); return; } await signOut(); data = []; showLogin(); },
  };
  if (actions[a]) actions[a]();
});
app.addEventListener('change', (ev) => {
  const t = ev.target; const a = t.getAttribute('data-act');
  if (a === 'group') { S.group = t.value; render(); }
  else if (a === 'hgroup') { S.hist.group = t.value; render(); }
  else if (t.getAttribute('data-f')) {
    S.draft[t.getAttribute('data-f')] = t.value;
    if (t.getAttribute('data-rerender')) { S.draft.errors = {}; render(); } else syncBtn();
  } else if (t.getAttribute('data-ef')) { S.exf[t.getAttribute('data-ef')] = t.value; S.exf.err = {}; render(); }
});
app.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.getAttribute('data-f') && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) { S.draft[t.getAttribute('data-f')] = t.value; syncBtn(); }
  else if (t.hasAttribute('data-s')) { S.exf.sets[+t.getAttribute('data-s')][t.getAttribute('data-k')] = t.value; syncBtn(); }
});
// свайп по блоку тижня
let x0 = null;
app.addEventListener('touchstart', (e) => { x0 = e.target.closest('#weektile') ? e.touches[0].clientX : null; }, { passive: true });
app.addEventListener('touchend', (e) => {
  if (x0 === null) return;
  const dx = e.changedTouches[0].clientX - x0; x0 = null;
  if (Math.abs(dx) < 40) return;
  if (dx > 0) S.weekOff--; else if (S.weekOff < 0) S.weekOff++;
  render();
}, { passive: true });

// ---------- збереження в базі ----------
// Зміна спершу показується на екрані, потім іде в базу. Якщо база відмовила, перечитуємо дані з неї.
let queue = Promise.resolve();
function persist(w) {
  if (!USE_SUPABASE) return;
  const copy = JSON.parse(JSON.stringify(w));
  queue = queue.then(() => saveActivity(copy)).catch(onSaveError);
}
function remove(id) {
  if (!USE_SUPABASE) return;
  queue = queue.then(() => deleteActivity(id)).catch(onSaveError);
}
async function onSaveError(err) {
  console.error(err);
  toast('Не вдалося зберегти: ' + err.message);
  try {
    data = (await getActivities(undefined, catalog)).map((a) => ({ ...a, exercises: a.exercises ?? undefined }));
    sortData();
    if (S.route.name === 'workout' && !byId(S.route.id)) S.route = { name: 'home' };
    render();
  } catch (e) { console.error(e); }
}

// ---------- вхід ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LOGO = '<svg width="44" height="44" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 14v20M33.5 14v20M8 19v10M40 19v10M14.5 24h19"/><path d="M8 24H5M40 24h3"/></svg>';
function showLogin(msg = '') {
  app.innerHTML = `<form id="login" class="login" autocomplete="on" novalidate>
    <div class="logo">${LOGO}</div>
    <h1>N-Gym</h1><div class="sub">Журнал тренувань</div>
    <label class="lb" for="em" style="margin-top:0">Пошта</label>
    <input class="inp" id="em" type="email" name="email" autocomplete="username" inputmode="email" placeholder="name@email.com">
    <div class="errm" id="emerr" hidden>Невірний формат пошти: потрібна @ і крапка в домені</div>
    <label class="lb" for="pw">Пароль</label>
    <div class="pwwrap"><input class="inp" id="pw" type="password" name="password" autocomplete="current-password" placeholder="••••••••"><button type="button" class="show" id="showpw">Показати</button></div>
    <div class="errbox" id="lerr" ${msg ? '' : 'hidden'}>${esc(msg)}</div>
    <button class="cta login-btn" type="submit" id="lbtn" disabled>Увійти</button></form>`;
}
function loginState() {
  const em = document.getElementById('em'); const pw = document.getElementById('pw');
  if (!em || !pw) return;
  const v = em.value.trim();
  const bad = v !== '' && !EMAIL_RE.test(v);
  em.classList.toggle('err', bad);
  document.getElementById('emerr').hidden = !bad;
  document.getElementById('lbtn').disabled = !(v && !bad && pw.value);
}
app.addEventListener('input', (ev) => {
  if (ev.target.id === 'em' || ev.target.id === 'pw') {
    const e = document.getElementById('lerr'); if (e) e.hidden = true;
    document.getElementById('pw').classList.remove('err');
    loginState();
  }
});
app.addEventListener('click', (ev) => {
  if (ev.target.id !== 'showpw') return;
  const pw = document.getElementById('pw'); const show = pw.type === 'password';
  pw.type = show ? 'text' : 'password'; ev.target.textContent = show ? 'Сховати' : 'Показати';
});
app.addEventListener('submit', async (ev) => {
  if (ev.target.id !== 'login') return;
  ev.preventDefault();
  const email = document.getElementById('em').value.trim();
  if (!EMAIL_RE.test(email)) { loginState(); return; }
  const btn = document.getElementById('lbtn'); btn.disabled = true; btn.textContent = 'Входжу…';
  try {
    await signIn(email, document.getElementById('pw').value);
    app.innerHTML = '<p style="padding:24px;color:#8d989f">Завантаження…</p>';
    await loadAll();
  } catch (err) {
    const pwVal = document.getElementById('pw').value;
    showLogin(/invalid|credentials|password|Невірна/i.test(err.message) ? 'Невірна пошта або пароль. Спробуй ще раз.' : err.message);
    document.getElementById('pw').classList.add('err');
    document.getElementById('em').value = email;
    document.getElementById('pw').value = pwVal;
    loginState();
  }
});

// ---------- старт ----------
async function loadAll() {
  catalog = await getCatalog();
  const [profile, activities] = await Promise.all([getProfile(), getActivities(undefined, catalog)]);
  S.profile = profile;
  data = activities.map((a) => ({ ...a, exercises: a.exercises ?? undefined }));
  types = new Map(catalog.activity_types.map((t) => [t.id, t]));
  TODAY = todayInTz(profile.timezone);
  const t = parse(TODAY);
  S.hist.y = t.getFullYear(); S.hist.m = t.getMonth();
  S.route = { name: 'home' };
  sortData();
  render();
}
async function start() {
  try {
    if (!(await getSession())) { showLogin(); return; }
    await loadAll();
  } catch (err) {
    console.error(err);
    app.innerHTML = `<p class="err" style="padding:24px">Не вдалося завантажити дані: ${esc(err.message)}</p>`;
  }
}
start();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker не запустився', err));
}
