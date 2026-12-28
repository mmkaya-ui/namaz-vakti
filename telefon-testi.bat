@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Namaz ve Zikir - Telefon testi
:bas
node scripts\android-test.mjs
set SONUC=%errorlevel%
echo.
if "%SONUC%"=="0" (echo Bitti. Bu pencereyi kapatabilirsin.) else (echo TAMAMLANAMADI. Nedeni yukarida yaziyor.)
echo Testi yeniden calistirmak icin bir tusa bas.
pause >nul
goto bas
