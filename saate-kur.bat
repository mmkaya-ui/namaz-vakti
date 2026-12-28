@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Namaz ve Zikir - Saate kur
node scripts\watch-install.mjs
echo.
pause
