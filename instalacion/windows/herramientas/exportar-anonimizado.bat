@echo off
setlocal EnableExtensions
set "BASE=%~dp0.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
set "ARCHIVO_CONFIG=%BASE%\config.env"
set "NODE=node"
if exist "%BASE%\node\node.exe" set "NODE=%BASE%\node\node.exe"
REM Crea una copia SIN DNI ni nombres para que los desarrolladores revisen un problema.
REM Entregue el archivo resultante en USB; no lo suba a internet.
cd /d "%BASE%\app\backend"
"%NODE%" --disable-warning=ExperimentalWarning src\cli.js exportar-anonimizado
pause
