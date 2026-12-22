import { createClient } from '../vendor/supabase.js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '../config.js';
import { enrichActivities } from './enrich.js';

// Дані з Supabase. Повертає те саме, що й lib/data-json.js, тож сторінка не помічає різниці.

// Клієнт створюється при першому зверненні: без налаштувань у config.js сторінка працює як демо.
let _client = null;
const client = new Proxy(
  {},
  {
    get(_, key) {
      _client ??= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
      return _client[key];
    },
  },
);

function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

// ---------- вхід ----------
export async function getSession() {
  const { data } = await client.auth.getSession();
  return data.session?.user ?? null;
}
export async function signIn(email, password) {
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Невірна пошта або пароль' : error.message);
  return data.user;
}
// Вхід через Google. Supabase сам перенаправляє на Google і повертає назад на цю ж адресу.
export async function signInWithGoogle() {
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${location.origin}/` },
  });
  if (error) throw new Error(error.message);
}
export async function signOut() {
  await client.auth.signOut();
}

// ---------- читання ----------
export async function getCatalog() {
  const [t, e, c] = await Promise.all([
    client.from('activity_types').select('id,name_uk,kind,stats_group,has_distance,is_active').order('id'),
    client.from('exercises').select('id,name_uk,muscle_group,is_active').order('name_uk'),
    client.from('cardio_kinds').select('id,name_uk,is_active').order('id'),
  ]);
  return { activity_types: check(t), exercises: check(e), cardio_kinds: check(c) };
}

export async function getProfile(userId) {
  const q = client.from('profiles').select('id,display_name,role,birth_date,sex,height_cm,timezone');
  return check(await (userId ? q.eq('id', userId) : q).limit(1).single());
}

const PAGE = 1000;
function toApp(r) {
  const w = { id: r.id, user_id: r.user_id, date: r.date, type_id: r.type_id };
  if (r.comment) w.comment = r.comment;
  if (r.duration_min != null) w.duration_min = r.duration_min;
  if (r.distance_m != null) w.distance_m = r.distance_m;
  if (r.cardio_kind_id) w.cardio_kind_id = r.cardio_kind_id;
  w.exercises = (r.activity_exercises ?? [])
    .sort((a, b) => a.position - b.position)
    .map((e) => ({
      exercise_id: e.exercise_id,
      sets: (e.sets ?? [])
        .sort((a, b) => a.position - b.position)
        .map((s) => (s.weight != null ? { reps: s.reps, weight: s.weight } : { reps: s.reps })),
    }));
  return w;
}

export async function getActivities(userId, catalog = null) {
  const cat = catalog ?? (await getCatalog());
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const part = check(
      await client
        .from('activities')
        .select(
          'id,user_id,date,type_id,comment,duration_min,distance_m,cardio_kind_id,activity_exercises(exercise_id,position,sets(position,reps,weight))',
        )
        .order('date', { ascending: false })
        .order('id')
        .range(from, from + PAGE - 1),
    );
    rows.push(...part);
    if (part.length < PAGE) break;
  }
  const kinds = new Map(cat.activity_types.map((t) => [t.id, t.kind]));
  const list = rows.map(toApp).map((w) => {
    if (kinds.get(w.type_id) !== 'strength') delete w.exercises; // exercises є лише у силових
    return w;
  });
  return enrichActivities(list, cat);
}

// ---------- запис ----------
// Тренування зберігається разом із вправами й підходами одним запитом (RPC save_activity).
export async function saveActivity(w) {
  const p = {
    id: w.id,
    date: w.date,
    type_id: w.type_id,
    comment: w.comment ?? '',
    duration_min: w.duration_min ?? null,
    distance_m: w.distance_m ?? null,
    cardio_kind_id: w.cardio_kind_id ?? null,
  };
  if (w.exercises) {
    p.exercises = w.exercises.map((e) => ({
      exercise_id: e.exercise_id,
      sets: e.sets.map((s) => ({ reps: s.reps, weight: s.weight ?? null })),
    }));
  }
  check(await client.rpc('save_activity', { p }));
}

export async function deleteActivity(id) {
  check(await client.from('activities').delete().eq('id', id));
}

// ---------- оплати (пакети занять) ----------
const PAY_COLS = 'id,user_id,type_id,paid_on,sessions_count,amount,note,activated_on';

export async function getPayments() {
  return check(await client.from('payments').select(PAY_COLS).order('paid_on', { ascending: false }).order('id'));
}

// Зберігає оплату: нову (id задає сторінка) або зміни наявної. Дату активації тут не чіпаємо.
export async function savePayment(p) {
  const { data } = await client.auth.getSession();
  const row = {
    id: p.id,
    user_id: data.session.user.id,
    type_id: p.type_id,
    paid_on: p.paid_on,
    sessions_count: p.sessions_count,
    amount: p.amount ?? null,
    note: p.note ? p.note : null,
  };
  return check(await client.from('payments').upsert(row, { onConflict: 'id' }).select(PAY_COLS).single());
}

// Активація: цикл починається з цієї дати, попередня оплата цього типу закривається.
export async function activatePayment(id, date) {
  return check(await client.from('payments').update({ activated_on: date }).eq('id', id).select(PAY_COLS).single());
}

export async function deletePayment(id) {
  check(await client.from('payments').delete().eq('id', id));
}
