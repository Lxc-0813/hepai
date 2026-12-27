@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 24 LTS, then run this file again.
  pause
  exit /b 1
)
node scripts/prepare.js
echo Open http://localhost:4173 in your browser.
echo Press Ctrl+C to stop.
node web/server.js
pause
