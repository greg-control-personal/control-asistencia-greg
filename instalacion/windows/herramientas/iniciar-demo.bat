@echo off
setlocal EnableExtensions
set "BASE=%~dp0.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
set "ARCHIVO_CONFIG=%BASE%\config.env"
set "NODE=node"
if exist "%BASE%\node\node.exe" set "NODE=%BASE%\node\node.exe"
REM Modo demostracion con datos ficticios (para la PC de pruebas o para mostrar al docente).
set "CARPETA_DATOS=%BASE%\datos-demo-local"
cd /d "%BASE%\app\backend"
start "" "%NODE%" --disable-warning=ExperimentalWarning src\servidor.js --demo --reiniciar
timeout /t 4 >nul
start "" msedge --app=http://localhost:3000 2>nul || start "" http://localhost:3000
