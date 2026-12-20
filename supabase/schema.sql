-- N-gym: схема бази даних для Supabase (етап 2).
-- Як запустити: Supabase → SQL Editor → New query → вставити весь файл → Run.
-- Файл можна запускати повторно: він нічого не видаляє й не ламає наявні дані.
-- Схема описана в docs/architecture.md.

-- ============================================================
-- Службові функції
-- ============================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================
-- 1. profiles: користувачі
-- ============================================================

create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 50),
  role         text not null default 'user' check (role in ('user', 'admin')),
  birth_date   date,
  sex          text check (sex in ('male', 'female', 'other')),
  height_cm    integer check (height_cm between 50 and 260),
  timezone     text not null default 'Europe/Kyiv',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Чи поточний користувач адміністратор. security definer, щоб читати profiles повз правила доступу.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

-- Захист профілю: роль змінює тільки адмін (або SQL-редактор Supabase), часовий пояс має існувати.
create or replace function public.profiles_guard()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE'
     and new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'Змінювати роль може лише адміністратор';
  end if;
  if not exists (select 1 from pg_timezone_names where name = new.timezone) then
    raise exception 'Невідомий часовий пояс: %', new.timezone;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard
  before insert or update on public.profiles
  for each row execute function public.profiles_guard();

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Профіль створюється автоматично, коли з'являється акаунт входу.
-- Ім'я береться з метаданих акаунта (display_name) або з початку email.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(
      coalesce(
        nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
        nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
        'Користувач'
      ),
      50
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- 2-4. Довідники: типи тренувань, вправи, види кардіо
-- ============================================================

create table if not exists public.activity_types (
  id           text primary key check (id ~ '^[a-z0-9_]+$'),
  name_uk      text not null check (btrim(name_uk) <> ''),
  kind         text not null check (kind in ('strength', 'cardio', 'timed', 'visit')),
  stats_group  text not null check (stats_group in ('strength', 'cardio', 'swimming', 'sauna', 'yoga', 'stretching')),
  has_distance boolean not null default false,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.exercises (
  id           text primary key check (id ~ '^[a-z0-9_]+$'),
  name_uk      text not null check (btrim(name_uk) <> ''),
  muscle_group text not null check (muscle_group in ('груди', 'спина', 'ноги', 'плечі', 'біцепс', 'тріцепс')),
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.cardio_kinds (
  id         text primary key check (id ~ '^[a-z0-9_]+$'),
  name_uk    text not null check (btrim(name_uk) <> ''),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists activity_types_updated_at on public.activity_types;
create trigger activity_types_updated_at
  before update on public.activity_types
  for each row execute function public.set_updated_at();

drop trigger if exists exercises_updated_at on public.exercises;
create trigger exercises_updated_at
  before update on public.exercises
  for each row execute function public.set_updated_at();

drop trigger if exists cardio_kinds_updated_at on public.cardio_kinds;
create trigger cardio_kinds_updated_at
  before update on public.cardio_kinds
  for each row execute function public.set_updated_at();

-- ============================================================
-- 5. activities: тренування (один рядок = одне тренування чи заняття)
-- ============================================================

create table if not exists public.activities (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  date           date not null,
  type_id        text not null references public.activity_types (id),
  comment        text check (comment is null or char_length(comment) <= 255),
  duration_min   integer check (duration_min between 1 and 1440),
  distance_m     integer check (distance_m between 1 and 50000),
  cardio_kind_id text references public.cardio_kinds (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists activities_user_date_idx on public.activities (user_id, date desc);

-- Правила за типом тренування (див. docs/architecture.md, «Правила за типом»).
-- Силове тренування може тимчасово не мати вправ: воно просто не рахується в статистиці.
create or replace function public.activities_validate()
returns trigger
language plpgsql
as $$
declare
  t record;
  tz text;
begin
  select kind, has_distance into t from public.activity_types where id = new.type_id;
  select timezone into tz from public.profiles where id = new.user_id;

  if new.date > (now() at time zone coalesce(tz, 'Europe/Kyiv'))::date then
    raise exception 'Дата не може бути в майбутньому';
  end if;

  if new.distance_m is not null and not t.has_distance then
    raise exception 'Для цього типу тренування не можна вказувати дистанцію';
  end if;

  if t.kind = 'strength' then
    if new.duration_min is not null or new.cardio_kind_id is not null then
      raise exception 'У силового тренування не може бути тривалості чи виду кардіо';
    end if;
  elsif t.kind = 'cardio' then
    if new.duration_min is null then raise exception 'Для кардіо потрібна тривалість'; end if;
    if new.cardio_kind_id is null then raise exception 'Для кардіо потрібен вид кардіо'; end if;
  elsif t.kind = 'timed' then
    if new.duration_min is null then raise exception 'Для цього типу потрібна тривалість'; end if;
    if new.cardio_kind_id is not null then raise exception 'Вид кардіо можна вказувати лише для кардіо'; end if;
  elsif t.kind = 'visit' then
    if new.duration_min is not null or new.cardio_kind_id is not null or new.distance_m is not null then
      raise exception 'Для цього типу можна вказати лише дату й коментар';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists activities_validate on public.activities;
create trigger activities_validate
  before insert or update on public.activities
  for each row execute function public.activities_validate();

drop trigger if exists activities_updated_at on public.activities;
create trigger activities_updated_at
  before update on public.activities
  for each row execute function public.set_updated_at();

-- ============================================================
-- 6. activity_exercises: вправа всередині силового тренування
-- ============================================================

create table if not exists public.activity_exercises (
  id          uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities (id) on delete cascade,
  exercise_id text not null references public.exercises (id),
  position    integer not null check (position >= 1),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (activity_id, position)
);

create or replace function public.activity_exercises_validate()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1
    from public.activities a
    join public.activity_types t on t.id = a.type_id
    where a.id = new.activity_id and t.kind = 'strength'
  ) then
    raise exception 'Вправи можна додавати лише до силового тренування';
  end if;
  return new;
end;
$$;

drop trigger if exists activity_exercises_validate on public.activity_exercises;
create trigger activity_exercises_validate
  before insert or update on public.activity_exercises
  for each row execute function public.activity_exercises_validate();

drop trigger if exists activity_exercises_updated_at on public.activity_exercises;
create trigger activity_exercises_updated_at
  before update on public.activity_exercises
  for each row execute function public.set_updated_at();

-- ============================================================
-- 7. sets: підходи
-- ============================================================

create table if not exists public.sets (
  id                   uuid primary key default gen_random_uuid(),
  activity_exercise_id uuid not null references public.activity_exercises (id) on delete cascade,
  position             integer not null check (position >= 1),
  reps                 integer not null check (reps between 1 and 200),
  weight               integer check (weight between 1 and 500),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (activity_exercise_id, position)
);

drop trigger if exists sets_updated_at on public.sets;
create trigger sets_updated_at
  before update on public.sets
  for each row execute function public.set_updated_at();

-- ============================================================
-- 8. payments: оплати пакетів занять (йога, стретчинг тощо)
-- ============================================================
-- Пакет за кількістю занять, без терміну. Поки activated_on порожнє, цикл не почався.
-- Активна оплата = та, де activated_on найпізніша для користувача й типу; попередні закриті
-- (залишок згоряє). Заняття списуються з дати активації. Валюта не зберігається (гривні).

create table if not exists public.payments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  type_id        text not null references public.activity_types (id),
  paid_on        date not null,
  sessions_count integer not null check (sessions_count > 0),
  amount         integer check (amount > 0),
  note           varchar(255),
  activated_on   date,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (activated_on is null or activated_on >= paid_on)
);

create index if not exists payments_user_type_idx on public.payments (user_id, type_id, activated_on desc);

-- Межі значень: занять від 1 до 1000, сума (необов'язкова) від 1 до 1 000 000 грн.
-- Спершу перевіряємо наявні оплати. Якщо хоч одна не вкладається в межі, скрипт зупиняється
-- і називає такі оплати: нічого не змінюється й не видаляється, їх виправляють вручну.
do $$
declare
  bad text;
begin
  select string_agg(format('%s (занять: %s, сума: %s)', id, coalesce(sessions_count::text, 'порожньо'), coalesce(amount::text, 'порожньо')), '; ')
  into bad
  from public.payments
  where sessions_count is null
     or sessions_count not between 1 and 1000
     or (amount is not null and amount not between 1 and 1000000);
  if bad is not null then
    raise exception 'Оплати, що не відповідають новим межам (занять 1..1000, сума 1..1000000): %. Виправ їх вручну й запусти скрипт ще раз.', bad;
  end if;
end $$;

alter table public.payments drop constraint if exists payments_sessions_range;
alter table public.payments add constraint payments_sessions_range
  check (sessions_count between 1 and 1000);
alter table public.payments drop constraint if exists payments_amount_range;
alter table public.payments add constraint payments_amount_range
  check (amount is null or amount between 1 and 1000000);

-- Перевірки оплати: дата не з майбутнього, оплату можна активувати лише один раз,
-- дата оплати не пізніша за активацію.
create or replace function public.payments_validate()
returns trigger
language plpgsql
as $$
declare
  today date;
begin
  select (now() at time zone coalesce(timezone, 'Europe/Kyiv'))::date into today
  from public.profiles where id = new.user_id;
  today := coalesce(today, current_date);

  if tg_op = 'INSERT' or new.paid_on is distinct from old.paid_on then
    if new.paid_on > today then
      raise exception 'Дата оплати не може бути в майбутньому';
    end if;
  end if;

  if tg_op = 'UPDATE' and old.activated_on is not null then
    if new.activated_on is distinct from old.activated_on then
      raise exception 'Оплату вже активовано';
    end if;
    -- Після активації змінити можна лише нотатку: інакше лічильник «3 з 8» стане хибним.
    if new.paid_on is distinct from old.paid_on
       or new.type_id is distinct from old.type_id
       or new.sessions_count is distinct from old.sessions_count
       or new.amount is distinct from old.amount
       or new.user_id is distinct from old.user_id then
      raise exception 'Активовану оплату змінити не можна, окрім нотатки';
    end if;
  end if;

  if new.activated_on is not null then
    if new.activated_on > today then
      raise exception 'Дата активації не може бути в майбутньому';
    end if;
    if new.activated_on < new.paid_on then
      raise exception 'Дата оплати не може бути пізніше за активацію';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists payments_validate on public.payments;
create trigger payments_validate
  before insert or update on public.payments
  for each row execute function public.payments_validate();

-- Нове заняття понад оплачені: якщо для групи типів є активна оплата й усі її заняття
-- вже використані, нове заняття (дата від активації) не зберігається.
-- Редагування наявного заняття не перевіряється.
create or replace function public.activities_pack_limit()
returns trigger
language plpgsql
as $$
declare
  grp  text;
  pk   record;
  used integer;
begin
  if exists (select 1 from public.activities where id = new.id) then
    return new;
  end if;

  select stats_group into grp from public.activity_types where id = new.type_id;

  select p.activated_on, p.sessions_count into pk
  from public.payments p
  join public.activity_types t on t.id = p.type_id
  where p.user_id = new.user_id and t.stats_group = grp and p.activated_on is not null
  order by p.activated_on desc, p.paid_on desc, p.id desc
  limit 1;

  if not found or new.date < pk.activated_on then
    return new;
  end if;

  select count(*) into used
  from public.activities a
  join public.activity_types t on t.id = a.type_id
  where a.user_id = new.user_id and t.stats_group = grp and a.date >= pk.activated_on
    and (t.kind <> 'strength'
         or exists (select 1 from public.activity_exercises ae where ae.activity_id = a.id));

  if used >= pk.sessions_count then
    raise exception 'Оплачені заняття закінчились (% з %). Спочатку додай і активуй нову оплату.', pk.sessions_count, pk.sessions_count;
  end if;

  return new;
end;
$$;

drop trigger if exists activities_pack_limit on public.activities;
create trigger activities_pack_limit
  before insert on public.activities
  for each row execute function public.activities_pack_limit();

drop trigger if exists payments_updated_at on public.payments;
create trigger payments_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

-- ============================================================
-- Правила доступу (Row Level Security)
-- ============================================================

alter table public.profiles           enable row level security;
alter table public.activity_types     enable row level security;
alter table public.exercises          enable row level security;
alter table public.cardio_kinds       enable row level security;
alter table public.activities         enable row level security;
alter table public.activity_exercises enable row level security;
alter table public.sets               enable row level security;
alter table public.payments           enable row level security;

-- Профіль: бачить і змінює лише свій (адмін може бачити всі).
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Довідники: читають усі, хто увійшов; змінює лише адмін.
do $$
declare
  tbl text;
begin
  foreach tbl in array array['activity_types', 'exercises', 'cardio_kinds'] loop
    execute format('drop policy if exists %I on public.%I', tbl || '_select', tbl);
    execute format('create policy %I on public.%I for select to authenticated using (true)', tbl || '_select', tbl);
    execute format('drop policy if exists %I on public.%I', tbl || '_admin_write', tbl);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',
      tbl || '_admin_write', tbl
    );
  end loop;
end;
$$;

-- Тренування: лише власні.
drop policy if exists activities_own on public.activities;
create policy activities_own on public.activities
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Вправи й підходи: лише ті, що належать власним тренуванням.
drop policy if exists activity_exercises_own on public.activity_exercises;
create policy activity_exercises_own on public.activity_exercises
  for all to authenticated
  using (exists (
    select 1 from public.activities a where a.id = activity_id and a.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.activities a where a.id = activity_id and a.user_id = auth.uid()
  ));

drop policy if exists sets_own on public.sets;
create policy sets_own on public.sets
  for all to authenticated
  using (exists (
    select 1
    from public.activity_exercises ae
    join public.activities a on a.id = ae.activity_id
    where ae.id = activity_exercise_id and a.user_id = auth.uid()
  ))
  with check (exists (
    select 1
    from public.activity_exercises ae
    join public.activities a on a.id = ae.activity_id
    where ae.id = activity_exercise_id and a.user_id = auth.uid()
  ));

-- Оплати: кожен бачить і змінює лише свої.
drop policy if exists payments_own on public.payments;
create policy payments_own on public.payments
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Права на таблиці: тільки для тих, хто увійшов. Анонімний доступ закритий повністю.
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on
  public.activity_types, public.exercises, public.cardio_kinds,
  public.activities, public.activity_exercises, public.sets, public.payments
  to authenticated;

-- ============================================================
-- save_activity: зберегти тренування разом із вправами й підходами одним запитом
-- ============================================================
-- Приймає JSON одного тренування:
--   { "id": "...", "date": "2026-12-19", "type_id": "full_body_back", "comment": "...",
--     "duration_min": 30, "distance_m": 500, "cardio_kind_id": "elliptical",
--     "exercises": [ { "exercise_id": "lat_pulldown", "sets": [ { "reps": 10, "weight": 60 } ] } ] }
-- Усе зберігається разом або нічого. Працює з правами користувача, тож чужі дані змінити неможливо.

create or replace function public.save_activity(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id    uuid := coalesce(nullif(p ->> 'id', '')::uuid, gen_random_uuid());
  v_kind  text;
  ex      jsonb;
  st      jsonb;
  ex_pos  integer := 0;
  st_pos  integer;
  ae_id   uuid;
begin
  if auth.uid() is null then
    raise exception 'Потрібно увійти';
  end if;

  insert into public.activities (id, user_id, date, type_id, comment, duration_min, distance_m, cardio_kind_id)
  values (
    v_id,
    auth.uid(),
    (p ->> 'date')::date,
    p ->> 'type_id',
    nullif(btrim(coalesce(p ->> 'comment', '')), ''),
    (p ->> 'duration_min')::integer,
    (p ->> 'distance_m')::integer,
    nullif(p ->> 'cardio_kind_id', '')
  )
  on conflict (id) do update set
    date           = excluded.date,
    type_id        = excluded.type_id,
    comment        = excluded.comment,
    duration_min   = excluded.duration_min,
    distance_m     = excluded.distance_m,
    cardio_kind_id = excluded.cardio_kind_id
  where public.activities.user_id = auth.uid();

  if not exists (select 1 from public.activities where id = v_id and user_id = auth.uid()) then
    raise exception 'Тренування не знайдено';
  end if;

  select t.kind into v_kind
  from public.activities a join public.activity_types t on t.id = a.type_id
  where a.id = v_id;

  -- Вправи не силового тренування не зберігаємо; для силового замінюємо список, якщо його передали.
  if v_kind <> 'strength' then
    delete from public.activity_exercises where activity_id = v_id;
  elsif p ? 'exercises' then
    delete from public.activity_exercises where activity_id = v_id;
    for ex in select * from jsonb_array_elements(coalesce(p -> 'exercises', '[]'::jsonb)) loop
      ex_pos := ex_pos + 1;
      insert into public.activity_exercises (activity_id, exercise_id, position)
      values (v_id, ex ->> 'exercise_id', ex_pos)
      returning id into ae_id;

      st_pos := 0;
      for st in select * from jsonb_array_elements(coalesce(ex -> 'sets', '[]'::jsonb)) loop
        st_pos := st_pos + 1;
        insert into public.sets (activity_exercise_id, position, reps, weight)
        values (ae_id, st_pos, (st ->> 'reps')::integer, (st ->> 'weight')::integer);
      end loop;
    end loop;
  end if;

  return v_id;
end;
$$;

revoke all on function public.save_activity(jsonb) from public, anon;
grant execute on function public.save_activity(jsonb) to authenticated;
