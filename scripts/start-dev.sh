#!/usr/bin/env bash
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo ""
echo "  Lead Generation Antigravity - Dev"
echo "  --------------------------------"
echo ""

cd "$ROOT"
if ! command -v npx &>/dev/null; then
  echo "npx not found. Install Node.js first."
  exit 1
fi

npx concurrently@9 \
  --names "backend,frontend" \
  --prefix-colors "blue,green" \
  "cd backend && python -m uvicorn src.api.app:app --reload --host 0.0.0.0 --port 8000" \
  "cd client && npm run dev"
