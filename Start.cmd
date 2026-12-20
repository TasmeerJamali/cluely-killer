@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22 or newer first.
  pause
  exit /b 1
)
if not exist "node_modules\.bin\electron.cmd" (
  call npm.cmd ci --no-fund --no-audit
  if errorlevel 1 (
    echo Could not install dependencies. Check your connection and retry.
    pause
    exit /b 1
  )
)
call npm.cmd start
if errorlevel 1 pause
