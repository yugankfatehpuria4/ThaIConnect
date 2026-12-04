#!/usr/bin/env bash
# Starts the three services for local development in one terminal:
#
#   backend     http://localhost:5002   (API + live updates)
#   ai-service  http://localhost:5001   (ML predictions + AI chat)
#   web         http://localhost:3010   (open this in the browser)
#
#   ./scripts/dev.sh
#
# Each line of output starts with the service name. Press Ctrl+C once to stop
# all three. First-time setup (installing packages, .env files) is in
# GETTING_STARTED.md.

set -u
cd "$(dirname "$0")/.."
repo="$(pwd)"

# Stop with a clear message if setup hasn't been done yet.
missing=0
for file in backend/.env ai-service/.env backend/node_modules frontend/node_modules ai-service/venv; do
  if [ ! -e "$file" ]; then
    echo "Missing: $file"
    missing=1
  fi
done
if [ "$missing" = 1 ]; then
  echo "Run the one-time setup in GETTING_STARTED.md first."
  exit 1
fi

# Refuse to start if a port is already taken (usually an old copy still running).
for port in 5001 5002 3010; do
  if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "Port $port is already in use. Stop whatever is running there first:"
    lsof -nP -iTCP:"$port" -sTCP:LISTEN
    exit 1
  fi
done

# Runs one service and prefixes every output line with its name.
run() {
  local name="$1" dir="$2"
  shift 2
  (cd "$repo/$dir" && "$@" 2>&1 | sed -u "s/^/[$name] /") &
}

# Ctrl+C (or one service crashing the script) stops everything we started.
trap 'echo; echo "Stopping..."; kill 0' INT TERM EXIT

run ai      ai-service venv/bin/python app.py
run backend backend    npm run dev
run web     frontend   npm run dev

echo "Starting... open http://localhost:3010 when [web] says Ready. Ctrl+C stops all."
wait
