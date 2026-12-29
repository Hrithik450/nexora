#!/usr/bin/env sh
set -eu

if [ "${DB_AUTO_PUSH:-true}" = "true" ]; then
  echo "[api-entrypoint] Applying Drizzle database schema..."
  attempt=1
  max_attempts="${DB_PUSH_MAX_ATTEMPTS:-15}"
  until pnpm exec drizzle-kit push --force; do
    if [ "$attempt" -ge "$max_attempts" ]; then
      echo "[api-entrypoint] drizzle-kit push failed after $attempt attempts" >&2
      exit 1
    fi
    attempt=$((attempt + 1))
    echo "[api-entrypoint] Waiting for PostgreSQL before schema push (retry $attempt/$max_attempts)..."
    sleep 2
  done
fi

if [ "${DB_AUTO_SEED:-true}" = "true" ]; then
  echo "[api-entrypoint] Running idempotent database seed..."
  pnpm exec tsx --tsconfig tsconfig.base.json packages/db/src/seed.ts
fi

echo "[api-entrypoint] Starting @lms/server..."
exec node apps/server/dist/index.mjs
