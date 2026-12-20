#!/usr/bin/env bash
# Перевірка SQL-схеми на тимчасовій базі. Потрібен запущений Postgres.
# Змінні: PGHOST PGPORT PGUSER (як для psql). Створює і видаляє базу ngym_test.
set -euo pipefail
cd "$(dirname "$0")/.."
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists ngym_test" -c "create database ngym_test"
for f in tests/stubs schema seed; do $P -d ngym_test -f "supabase/$f.sql" >/dev/null 2>&1 || { $P -d ngym_test -f "supabase/$f.sql"; exit 1; }; done
$P -d ngym_test -f supabase/tests/rls.sql
$P -d ngym_test -f supabase/tests/payments_limits.sql

# Повторний запуск схеми не змінює даних, а оплату поза межами називає й зупиняється.
$P -d ngym_test -f supabase/schema.sql >/dev/null 2>&1
$P -d ngym_test -c "alter table public.payments drop constraint payments_sessions_range" \
  -c "insert into public.payments(user_id,type_id,paid_on,sessions_count) values ('00000000-0000-0000-0000-00000000000a','yoga',current_date,5000)"
before=$($P -d ngym_test -At -c "select count(*) from public.payments")
if out=$($P -d ngym_test -f supabase/schema.sql 2>&1); then echo "Схема мала зупинитися на оплаті поза межами"; exit 1; fi
echo "$out" | grep -q "не відповідають новим межам" || { echo "$out"; exit 1; }
after=$($P -d ngym_test -At -c "select count(*) from public.payments")
[ "$before" = "$after" ] || { echo "Оплати змінилися"; exit 1; }
echo "Перевірка наявних оплат: OK"
$P -d postgres -c "drop database ngym_test"
