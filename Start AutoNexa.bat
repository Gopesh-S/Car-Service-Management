@echo off
title AutoNexa
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Install the LTS version from https://nodejs.org and try again. & pause & exit /b 1)
node -e "require('node:sqlite')" >nul 2>nul || (echo Your Node.js is too old. Install the current LTS from https://nodejs.org & pause & exit /b 1)
node --no-warnings server\server.mjs
if errorlevel 1 pause
