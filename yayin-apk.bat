@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Namaz ve Zikir - Yayin APK
:bas
node scripts\release-apk.mjs --derle
echo.
echo Bitti. Bu pencereyi kapatabilirsin. Yeniden denemek icin bir tusa bas.
pause >nul
goto bas
