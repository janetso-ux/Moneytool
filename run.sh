#!/usr/bin/env bash
# Starts Moneytool: FastAPI backend on :8000 + Vite frontend on :5173.
# First run sets up a Python venv and installs npm packages; after that it's fast.
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"

if [ ! -f "$BACKEND_DIR/.env" ]; then
  echo "No backend/.env found — copying backend/.env.example."
  echo "Add your ANTHROPIC_API_KEY there to enable research report analysis."
  cp "$BACKEND_DIR/.env.example" "$BACKEND_DIR/.env"
fi

if [ ! -d "$BACKEND_DIR/venv" ]; then
  echo "Setting up Python virtual environment..."
  python3 -m venv "$BACKEND_DIR/venv"
  "$BACKEND_DIR/venv/bin/pip" install --upgrade pip -q
  "$BACKEND_DIR/venv/bin/pip" install -r "$BACKEND_DIR/requirements.txt" -q
fi

if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
  echo "Installing frontend dependencies..."
  (cd "$FRONTEND_DIR" && npm install)
fi

cleanup() {
  echo ""
  echo "Stopping Moneytool..."
  kill "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
  wait "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "Starting backend on http://127.0.0.1:8000 ..."
(cd "$BACKEND_DIR" && "venv/bin/uvicorn" app.main:app --port 8000) &
BACKEND_PID=$!

echo "Starting frontend on http://localhost:5173 ..."
(cd "$FRONTEND_DIR" && npm run dev) &
FRONTEND_PID=$!

echo ""
echo "Moneytool is running:"
echo "  App:      http://localhost:5173"
echo "  API docs: http://127.0.0.1:8000/docs"
echo "Press Ctrl+C to stop."

wait
