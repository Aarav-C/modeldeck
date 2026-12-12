@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 set "PATH=C:\Program Files\nodejs;%PATH%"
node "%~dp0bin\modeldeck.mjs" %*
