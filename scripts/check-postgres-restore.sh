#!/usr/bin/env bash
set -euo pipefail

db_user="${POSTGRES_USER:-oda}"
db_name="${POSTGRES_DB:-oda}"
restore_db="oda_restore_check_${$}"
dump_file="$(mktemp)"
cleanup() {
  docker compose exec -T postgres psql -U "$db_user" -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"${restore_db}\"" >/dev/null 2>&1 || true
  rm -f "$dump_file"
}
trap cleanup EXIT

docker compose exec -T postgres pg_dump -U "$db_user" -d "$db_name" -Fc > "$dump_file"
docker compose exec -T postgres psql -U "$db_user" -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"${restore_db}\""
docker compose exec -T -i postgres pg_restore -U "$db_user" -d "$restore_db" --no-owner --no-privileges < "$dump_file"

for table in users journal_entries ledger_lines payment_intents queue_entries encounters orders; do
  source_count="$(docker compose exec -T postgres psql -U "$db_user" -d "$db_name" -Atqc "SELECT to_regclass('public.${table}') IS NOT NULL")"
  restore_count="$(docker compose exec -T postgres psql -U "$db_user" -d "$restore_db" -Atqc "SELECT to_regclass('public.${table}') IS NOT NULL")"
  if [[ "$source_count" != "$restore_count" ]]; then
    echo "Restore verification failed: table presence differs for ${table}" >&2
    exit 1
  fi
  if [[ "$source_count" == "t" ]]; then
    source_rows="$(docker compose exec -T postgres psql -U "$db_user" -d "$db_name" -Atqc "SELECT count(*) FROM public.\"${table}\"")"
    restored_rows="$(docker compose exec -T postgres psql -U "$db_user" -d "$restore_db" -Atqc "SELECT count(*) FROM public.\"${table}\"")"
    if [[ "$source_rows" != "$restored_rows" ]]; then
      echo "Restore verification failed: ${table} row count ${source_rows} != ${restored_rows}" >&2
      exit 1
    fi
    echo "${table}: ${restored_rows} rows restored"
  fi
done
