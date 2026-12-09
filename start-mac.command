#!/usr/bin/env bash
# Dead Air on Channel Nine launcher for macOS. Double-click this file.
# The first time, macOS may ask for confirmation: right-click (or Control-click) it and choose Open.
cd "$(dirname "$0")" || exit 1
bash start.sh "$@"
status=$?
echo
read -r -p "Press Return to close this window. " _ || true
exit $status
