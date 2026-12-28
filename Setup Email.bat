@echo off
title AutoNexa email setup
cd /d "%~dp0"
node --no-warnings server\setup-email.mjs
pause
