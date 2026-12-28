@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Namaz ve Zikir - Yayin APK
:bas
node scripts\release-apk.mjs --derle
set SONUC=%errorlevel%
echo.
if "%SONUC%"=="0" (echo Bitti. Bu pencereyi kapatabilirsin.) else (echo TAMAMLANAMADI. Nedeni yukarida yaziyor.)
echo Yeniden denemek icin bir tusa bas.
pause >nul
goto bas
