@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Namaz ve Zikir - Telefon testi
:bas
node scripts\android-test.mjs
echo.
echo Bitti. Bu pencereyi kapatabilirsin. Testi yeniden calistirmak icin bir tusa bas.
pause >nul
goto bas
