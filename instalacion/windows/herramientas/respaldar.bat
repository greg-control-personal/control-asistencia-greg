@echo off
setlocal EnableExtensions
set "BASE=%~dp0.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
set "ARCHIVO_CONFIG=%BASE%\config.env"
set "NODE=node"
if exist "%BASE%\node\node.exe" set "NODE=%BASE%\node\node.exe"
REM Copia de seguridad de la base de datos en datos\respaldos. Uso: respaldar.bat [motivo]
set "MOTIVO=%~1"
if "%MOTIVO%"=="" set "MOTIVO=manual"
cd /d "%BASE%\app\backend"
"%NODE%" --disable-warning=ExperimentalWarning src\cli.js respaldar %MOTIVO%
