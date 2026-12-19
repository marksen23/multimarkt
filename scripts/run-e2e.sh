#!/usr/bin/env bash
# Startet Backend + gebautes Frontend gegen Postgres und Redis und fährt
# den Playwright-Ende-zu-Ende-Test. Keine echten Gemini- oder eBay-Aufrufe.
#
# Voraussetzungen: Node 20, Postgres, Redis. Defaults passen zur lokalen
# docker-compose.yml (Ports 5433/6380). CI setzt DATABASE_URL/REDIS_URL.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

export PATH="${NVM_BIN:-}:$PATH"

need() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "$1 fehlt." >&2
    exit 1
  }
}

need node
need npm
need curl

if [[ -z "${DATABASE_URL:-}" ]]; then
  if command -v pg_isready >/dev/null 2>&1 && pg_isready -h 127.0.0.1 -p 5433 >/dev/null 2>&1; then
    export DATABASE_URL="postgres://resale:resale@127.0.0.1:5433/resale_os"
  else
    export DATABASE_URL="postgres://resale:resale@127.0.0.1:5432/resale_os"
  fi
fi

if [[ -z "${REDIS_URL:-}" ]]; then
  if command -v redis-cli >/dev/null 2>&1 && redis-cli -p 6380 ping >/dev/null 2>&1; then
    export REDIS_URL="redis://127.0.0.1:6380"
  else
    export REDIS_URL="redis://127.0.0.1:6379"
  fi
fi

export PORT="${PORT:-3000}"
export APP_USER_ID="${APP_USER_ID:-00000000-0000-0000-0000-000000000000}"
export APP_ACCESS_TOKEN="${APP_ACCESS_TOKEN:-e2e-not-a-secret}"
export JWT_SECRET="${JWT_SECRET:-e2e-not-a-secret}"
export INTERNAL_SERVICE_TOKEN="${INTERNAL_SERVICE_TOKEN:-e2e-not-a-secret}"
export WEBHOOK_SECRET_KLEINANZEIGEN="${WEBHOOK_SECRET_KLEINANZEIGEN:-e2e-not-a-secret}"
export PUBLIC_BASE_URL="${PUBLIC_BASE_URL:-http://127.0.0.1:${PORT}}"
export UPLOAD_DIR="${UPLOAD_DIR:-uploads}"
export SALE_CONFLICT_DEBOUNCE_MS="${SALE_CONFLICT_DEBOUNCE_MS:-15000}"
export E2E_GEMINI_STUB=true
export PHOTO_ENHANCEMENT_ENABLED=false
export BACKUP_ENABLED=false
export EBAY_ORDER_SYNC_ENABLED=false
export EBAY_OFFER_SYNC_ENABLED=false

# Keine echten Anbieter. Der Stub oben liefert den Analyse-Entwurf.
export GEMINI_API_KEY=
export GEMINI_VISION_MODEL=
export EBAY_CLIENT_ID=
export EBAY_CLIENT_SECRET=
export EBAY_RU_NAME=
export EBAY_REFRESH_TOKEN=
export S3_BUCKET=

echo "DATABASE_URL=${DATABASE_URL}"
echo "REDIS_URL=${REDIS_URL}"

if [[ ! -d backend/node_modules ]]; then
  (cd backend && npm ci)
fi
if [[ ! -d frontend/node_modules ]]; then
  (cd frontend && npm ci)
fi
if [[ ! -d e2e/node_modules ]]; then
  (cd e2e && npm install)
fi

echo "Frontend bauen…"
(cd frontend && npm run build)

echo "Backend bauen…"
(cd backend && npm run build)

echo "Datenbank leeren…"
node "$root/scripts/e2e-reset-db.cjs"

echo "Migrationen…"
(cd backend && npm run migration:run)

if [[ ! -d e2e/node_modules/@playwright/test ]]; then
  (cd e2e && npm install)
fi
(cd e2e && npx playwright install chromium)

log="${RUNNER_TEMP:-/tmp}/resale-e2e-backend.log"
(
  cd backend
  NODE_ENV=production node dist/main
) >"$log" 2>&1 &
pid=$!

cleanup() {
  local status=$?
  if kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  exit "$status"
}
trap cleanup EXIT

if ! node "$root/scripts/ci-wait-healthy.mjs" "http://127.0.0.1:${PORT}" "${BOOT_TIMEOUT_MS:-90000}" "$pid"; then
  echo "----- Backend-Log -----" >&2
  cat "$log" >&2 || true
  exit 1
fi

export E2E_BASE_URL="http://127.0.0.1:${PORT}"
set +e
(cd e2e && npx playwright test "$@")
status=$?
set -e
if [[ "$status" -ne 0 ]]; then
  echo "----- Backend-Log -----" >&2
  cat "$log" >&2 || true
fi
exit "$status"
