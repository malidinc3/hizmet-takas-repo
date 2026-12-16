@echo off
setlocal
cd /d "%~dp0"
curl.exe -fsS --max-time 2 http://127.0.0.1:5173/ 2>nul | findstr /L /C:"/src/main.jsx" >nul
if not errorlevel 1 (
  echo Site zaten calisiyor: http://127.0.0.1:5173/
  if /I not "%~1"=="--check" start "" "http://127.0.0.1:5173/"
  exit /b 0
)
if /I "%~1"=="--check" exit /b 1
if not exist "node_modules\.bin\vite.cmd" (
  echo Once frontend klasorunde npm.cmd ci komutunu calistirin.
  pause
  exit /b 1
)
call npm.cmd run dev -- --open
if errorlevel 1 pause
