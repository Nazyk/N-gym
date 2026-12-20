#!/usr/bin/env bash
# Перевірка SQL-схеми на тимчасовій базі. Потрібен запущений Postgres.
# Змінні: PGHOST PGPORT PGUSER (як для psql). Створює і видаляє базу ngym_test.
set -euo pipefail
cd "$(dirname "$0")/.."
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists ngym_test" -c "create database ngym_test"
for f in tests/stubs schema seed; do $P -d ngym_test -f "supabase/$f.sql" >/dev/null 2>&1 || { $P -d ngym_test -f "supabase/$f.sql"; exit 1; }; done
$P -d ngym_test -f supabase/tests/rls.sql
$P -d postgres -c "drop database ngym_test"
