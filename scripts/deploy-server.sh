#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

PM2_APP="${PM2_APP_NAME:-elektro-learn-backend}"
# sharp (and native addons) require Node 22; system node is often 18 — pin via nvm
NODE_MAJOR_REQUIRED="${NODE_MAJOR_REQUIRED:-22}"

echo "==> ElektroLearn backend deploy: $ROOT"

# Prefer nvm Node 22 so pm2/npm never pick system Node 18
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -s "$NVM_DIR/nvm.sh" ]; then
  # shellcheck disable=SC1090
  . "$NVM_DIR/nvm.sh"
  nvm use "$NODE_MAJOR_REQUIRED" >/dev/null || nvm use default >/dev/null || true
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js topilmadi."
  exit 1
fi

NODE_BIN="$(command -v node)"
NODE_VER="$(node -v 2>/dev/null || true)"
echo "==> Using node: $NODE_BIN ($NODE_VER)"
case "$NODE_VER" in
  v${NODE_MAJOR_REQUIRED}.*) ;;
  *)
    echo "ERROR: Node ${NODE_MAJOR_REQUIRED}.x required (got ${NODE_VER:-unknown}). Install via nvm and retry."
    exit 1
    ;;
esac

if [ ! -f .env ]; then
  echo ".env yo'q. Serverda .env mavjud bo'lishi kerak (git'ga kirmaydi)."
  exit 1
fi

echo "==> npm ci + build"
npm ci
npm run build

echo "==> Migratsiya"
npm run db:migrate

if ! command -v pm2 >/dev/null 2>&1; then
  echo "PM2 topilmadi. Qo'lda: node dist/main"
  exit 1
fi

echo "==> PM2 restart $PM2_APP (interpreter=$NODE_BIN)"
# Force interpreter so a later restart cannot fall back to system Node 18
if pm2 describe "$PM2_APP" >/dev/null 2>&1; then
  pm2 restart "$PM2_APP" --update-env --interpreter "$NODE_BIN"
else
  pm2 start dist/main.js --name "$PM2_APP" --interpreter "$NODE_BIN"
fi
pm2 save

echo "Deploy yakunlandi."
