#!/usr/bin/env bash
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND="$ROOT/backend"
VENV="$BACKEND/venv"

if [[ -x "$VENV/bin/python" ]]; then
  echo "Virtual env already exists: backend/venv"
else
  echo "Creating virtual environment: backend/venv"
  python3 -m venv "$VENV"
fi

echo ""
echo "Activate:"
echo "  source backend/venv/bin/activate"
echo ""
echo "Install packages:"
echo "  pip install -r backend/requirements.txt"
echo "  playwright install chromium"
echo ""
