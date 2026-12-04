#!/usr/bin/env bash
# Runs the Row Level Security test suite against a throwaway local PostgreSQL database.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres scripts/test-rls.sh
set -eo pipefail
cd "$(dirname "$0")/../supabase"
DB=victorien_rls_test
run() {
  psql -X -q -v ON_ERROR_STOP=1 -o /dev/null -d "$DB" -f "$1" 2>&1 | sed -E 's/^psql:[^ ]+ //; s/^NOTICE:  //'
}
dropdb --if-exists "$DB"
createdb "$DB"
PGOPTIONS='-c client_min_messages=warning' run tests/supabase-stub.sql
PGOPTIONS='-c client_min_messages=warning' run schema.sql
PGOPTIONS='-c client_min_messages=warning' run schema.sql   # must be safe to re-run
PGOPTIONS='-c client_min_messages=warning' run seed.sql
PGOPTIONS='-c client_min_messages=warning' run seed.sql     # must be safe to re-run
run tests/rls.test.sql
dropdb "$DB"
