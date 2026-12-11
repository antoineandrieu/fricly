#!/usr/bin/env bash
# Runs the DB-backed demo tests against a throwaway PostgreSQL container (loopback only, random
# password, auto-removed on exit). Usage: npm run test:demo --prefix backend
set -euo pipefail
NAME="fricly-demo-test-pg-$$"
PORT="${DEMO_TEST_PG_PORT:-55433}"
PW="$(head -c 12 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')"
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD="$PW" -e POSTGRES_DB=fricly_demo_test \
  -p "127.0.0.1:$PORT:5432" postgres:16-alpine >/dev/null
trap 'docker stop "$NAME" >/dev/null' EXIT
for _ in $(seq 1 30); do docker exec "$NAME" pg_isready -U postgres -d fricly_demo_test >/dev/null 2>&1 && break; sleep 1; done
sleep 2
DEMO_TEST_DATABASE_URL="postgresql://postgres:$PW@127.0.0.1:$PORT/fricly_demo_test" npx jest --runInBand demo-session.spec.ts
