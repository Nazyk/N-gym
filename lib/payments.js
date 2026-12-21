import { LIMITS } from './constants.js';

// Пакети занять: стан кожної оплати й лічильник «використано з оплачених».
// Правила: цикл починається з дати активації; нова активація закриває попередню оплату
// тієї ж групи типів (залишок згоряє); рахуються заняття цієї групи від дати активації.
// Група = stats_group типу (йога, стретчинг тощо), як і в лічильниках на головній.

// payments: [{ id, type_id, sessions_count, activated_on, paid_on }]
// activities: [{ date, type_id }] (вже без порожніх силових, які не рахуються)
// groupOf(type_id) повертає групу типу
export function summarizePayments(payments, activities, groupOf = (id) => id) {
  const byType = new Map();
  for (const p of payments) {
    const g = groupOf(p.type_id);
    if (!byType.has(g)) byType.set(g, []);
    byType.get(g).push(p);
  }
  const out = [];
  for (const [typeId, list] of byType) {
    const activated = list
      .filter((p) => p.activated_on)
      .sort((a, b) =>
        a.activated_on === b.activated_on
          ? a.paid_on < b.paid_on
            ? -1
            : a.paid_on > b.paid_on
              ? 1
              : a.id < b.id
                ? -1
                : 1
          : a.activated_on < b.activated_on
            ? -1
            : 1,
      );
    const dates = activities.filter((a) => groupOf(a.type_id) === typeId).map((a) => a.date);
    activated.forEach((p, i) => {
      const next = activated[i + 1];
      // Якщо наступна активація в той самий день, ця оплата закрита без занять.
      const end = next ? next.activated_on : null;
      const used = dates.filter((d) => d >= p.activated_on && (end === null ? true : d < end)).length;
      const active = !next;
      out.push({
        payment: p,
        group: typeId,
        state: active ? 'active' : 'closed',
        used,
        total: p.sessions_count,
        remaining: Math.max(0, p.sessions_count - used),
      });
    });
    list
      .filter((p) => !p.activated_on)
      .forEach((p) => {
        out.push({ payment: p, group: typeId, state: 'pending', used: 0, total: p.sessions_count, remaining: p.sessions_count });
      });
  }
  return out;
}

// Активна оплата групи або null.
export function activePack(summary, group) {
  return summary.find((s) => s.group === group && s.state === 'active') ?? null;
}

// Перевірка полів оплати для форми. Повертає { sessions?, amount? }: тексти помилок українською.
// Ті самі межі стоять у базі (CHECK у supabase/schema.sql).
const isInt = (v) => /^-?\d+$/.test(String(v).trim()) || (String(v).trim() !== '' && Number.isInteger(Number(v)));
export function validatePaymentFields({ sessions, amount }) {
  const e = {};
  const s = String(sessions ?? '').trim();
  if (s === '') e.sessions = 'Вкажіть кількість занять';
  else if (!isInt(s)) e.sessions = 'Кількість занять має бути цілим числом';
  else if (Number(s) < LIMITS.paySessionsMin || Number(s) > LIMITS.paySessionsMax) {
    e.sessions = `Кількість занять: від ${LIMITS.paySessionsMin} до ${LIMITS.paySessionsMax}`;
  }
  const a = String(amount ?? '').trim();
  if (a !== '') {
    if (!isInt(a)) e.amount = 'Сума має бути цілим числом гривень';
    else if (Number(a) < LIMITS.payAmountMin || Number(a) > LIMITS.payAmountMax) {
      e.amount = `Сума: від ${LIMITS.payAmountMin} до ${LIMITS.payAmountMax.toLocaleString('uk-UA')} ₴`;
    }
  }
  return e;
}
