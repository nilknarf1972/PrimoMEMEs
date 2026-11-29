@echo off
title PrimoImageSnatcher (:4196)
cd /d "%~dp0"
if not exist .env copy .env.example .env >nul
echo Starting PrimoImageSnatcher on http://127.0.0.1:4196  (close this window to stop it)
node scripts\gen-build-info.mjs >nul 2>&1
node server.mjs
pause
