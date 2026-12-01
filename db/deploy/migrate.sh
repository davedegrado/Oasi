#!/usr/bin/env bash
# Applica al database (Supabase) le migrazioni non ancora eseguite, in ordine, ciascuna in una transazione.
# Tiene traccia di quelle applicate in ops.schema_migrations: si può rilanciare senza rischi.
#
#   DATABASE_URL=postgresql://…  OASI_API_PASSWORD=…  db/deploy/migrate.sh [--seed]
#
# DATABASE_URL       connessione come utente "postgres" (Supabase → Connect → Session pooler)
# OASI_API_PASSWORD  password del ruolo con cui si collega l'API (impostata a ogni esecuzione)
# --seed             carica anche i seed (dati dimostrativi e configurazione di Oasi), una volta sola ciascuno
set -euo pipefail
: "${DATABASE_URL:?Imposta DATABASE_URL}"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
export PGOPTIONS="-c client_min_messages=warning"
q() { psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -X -q "$@"; }

q -c "create schema if not exists ops;
      create table if not exists ops.schema_migrations (name text primary key, applied_at timestamptz not null default now());"

apply() { # $1 = file, $2 = nome registrato
  if [[ "$(q -tA -c "select 1 from ops.schema_migrations where name = '$2'")" == "1" ]]; then echo "  già applicata: $2"; return; fi
  echo "▶ $2"
  # File e registrazione nella stessa transazione: se qualcosa fallisce non resta nulla a metà
  { echo "begin;"; sed -e '/^begin;$/d' -e '/^commit;$/d' "$1"; echo "insert into ops.schema_migrations (name) values ('$2');"; echo "commit;"; } | q -f -
}

for f in "$DIR"/migrations/*.sql; do apply "$f" "migration:$(basename "$f")"; done

# Supabase: spazio privato per i file (documenti, foto, certificati); in locale lo schema storage non c'è
if [[ "$(q -tA -c "select to_regclass('storage.buckets') is not null")" == "t" ]]; then
  q -c "insert into storage.buckets (id, name, public) values ('oasi-private', 'oasi-private', false) on conflict (id) do nothing" && echo "✓ bucket privato oasi-private presente"
fi

if [[ -n "${OASI_API_PASSWORD:-}" ]]; then
  q -c "alter role oasi_api password '${OASI_API_PASSWORD//\'/\'\'}'" && echo "✓ password del ruolo oasi_api impostata"
fi

if [[ "${1:-}" == "--seed" ]]; then
  for f in "$DIR"/seed/*.sql; do apply "$f" "seed:$(basename "$f")"; done
fi
echo "✓ Database aggiornato"
