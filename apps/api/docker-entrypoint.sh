#!/usr/bin/env sh
set -eu

if [ "${RUN_MIGRATIONS_ON_START:-false}" = "true" ]; then
  echo "[ka-book-api] Running Prisma migrations (migrate deploy)..."
  bunx prisma migrate deploy
fi

echo "[ka-book-api] Starting Express API on ${HOST:-0.0.0.0}:${PORT:-8000}..."
exec bun dist/server.js
