// Пакети занять: стан кожної оплати й лічильник «використано з оплачених».
// Правила: цикл починається з дати активації; нова активація закриває попередню оплату
// того ж типу (залишок згоряє); рахуються заняття цього типу від дати активації.

// payments: [{ id, type_id, sessions_count, activated_on, paid_on, created_at? }]
// activities: [{ date, type_id }] (вже без порожніх силових, якщо типи силові)
export function summarizePayments(payments, activities) {
  const byType = new Map();
  for (const p of payments) {
    if (!byType.has(p.type_id)) byType.set(p.type_id, []);
    byType.get(p.type_id).push(p);
  }
  const out = [];
  for (const [typeId, list] of byType) {
    const activated = list.filter((p) => p.activated_on)
      .sort((a, b) => (a.activated_on === b.activated_on
        ? (a.paid_on < b.paid_on ? -1 : a.paid_on > b.paid_on ? 1 : (a.id < b.id ? -1 : 1))
        : (a.activated_on < b.activated_on ? -1 : 1)));
    const dates = activities.filter((a) => a.type_id === typeId).map((a) => a.date);
    activated.forEach((p, i) => {
      const next = activated[i + 1];
      // Якщо наступна активація в той самий день, ця оплата закрита без занять.
      const end = next ? next.activated_on : null;
      const used = dates.filter((d) => d >= p.activated_on && (end === null ? true : d < end)).length;
      const active = !next;
      out.push({
        payment: p, type_id: typeId, state: active ? 'active' : 'closed',
        used, total: p.sessions_count, remaining: Math.max(0, p.sessions_count - used),
      });
    });
    list.filter((p) => !p.activated_on).forEach((p) => {
      out.push({ payment: p, type_id: typeId, state: 'pending', used: 0, total: p.sessions_count, remaining: p.sessions_count });
    });
  }
  return out;
}

// Активна оплата типу або null.
export function activePack(summary, typeId) {
  return summary.find((s) => s.type_id === typeId && s.state === 'active') ?? null;
}
