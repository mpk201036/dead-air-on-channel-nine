#!/usr/bin/env bash
# Dead Air on Channel Nine launcher for macOS and Linux. Run: bash start.sh
# Uses Python's built-in web server: nothing is installed or downloaded.
set -eu
cd "$(dirname "$0")"

PY=""
for candidate in python3.14 python3.13 python3.12 python3.11 python3.10 python3 python; do
  if command -v "$candidate" >/dev/null 2>&1 &&
     "$candidate" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null; then
    PY="$candidate"
    break
  fi
done

if [ -z "$PY" ]; then
  echo "Python 3.10 or newer wasn't found, so the room will open straight from its file instead."
  echo "(To use the local server, install Python from https://www.python.org/downloads/ and run 'bash start.sh' again.)"
  if command -v open >/dev/null 2>&1; then open index.html
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open index.html >/dev/null 2>&1 &
  else echo "Open index.html in your browser."
  fi
  exit 0
fi

exec "$PY" server.py "$@"
