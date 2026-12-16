@echo off
setlocal
title AnArA - local server
set "PORT=8080"
set "SITE_DIR=%~dp0"
set "URL=http://localhost:%PORT%/"
cd /d "%SITE_DIR%"
where python >nul 2>nul
if errorlevel 1 (
  echo Python not found.
  pause
  exit /b 1
)
echo Folder: %CD%
start "" "%URL%"
python -m http.server %PORT% --bind 127.0.0.1 --directory "%CD%"
pause