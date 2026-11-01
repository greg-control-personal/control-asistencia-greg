@echo off
setlocal EnableExtensions
set "BASE=%~dp0.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
set "ARCHIVO_CONFIG=%BASE%\config.env"
set "NODE=node"
if exist "%BASE%\node\node.exe" set "NODE=%BASE%\node\node.exe"
REM Inicia el sistema (lo usa iniciar-oculto.vbs). Los mensajes quedan en datos\registro.log
cd /d "%BASE%\app\backend"
"%NODE%" --disable-warning=ExperimentalWarning src\servidor.js >> "%BASE%\datos\registro.log" 2>&1
