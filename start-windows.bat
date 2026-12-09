@echo off
rem Dead Air on Channel Nine launcher for Windows. Double-click this file.
rem Uses Python's built-in web server: nothing is installed or downloaded.
setlocal
cd /d "%~dp0"

set "PY="
where py >nul 2>nul
if not errorlevel 1 (
  py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul
  if not errorlevel 1 set "PY=py -3"
)
if not defined PY (
  where python >nul 2>nul
  if not errorlevel 1 (
    python -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul
    if not errorlevel 1 set "PY=python"
  )
)
if not defined PY (
  echo Python 3.10 or newer wasn't found, so the room will open straight from its file instead.
  echo To use the local server, install Python from https://www.python.org/downloads/
  echo and tick "Add python.exe to PATH", then double-click start-windows.bat again.
  start "" "%~dp0index.html"
  if not defined C9_SMOKE pause
  exit /b 0
)

%PY% server.py %*
set "CODE=%errorlevel%"
if not defined C9_SMOKE pause
exit /b %CODE%
