@echo off
setlocal EnableExtensions
set "BASE=%~dp0.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
set "ARCHIVO_CONFIG=%BASE%\config.env"
set "NODE=node"
if exist "%BASE%\node\node.exe" set "NODE=%BASE%\node\node.exe"
REM Inicia el sistema (lo usa iniciar-oculto.vbs). Los mensajes quedan en datos\registro.log
set "SERVIDOR=%BASE%\app\backend\src\servidor.js"
if not exist "%SERVIDOR%" (
  >> "%BASE%\datos\registro.log" echo %DATE% %TIME% No se encontro el programa en %BASE%\app. Ejecute instalar.bat: los datos se conservan.
  exit /b 1
)
"%NODE%" --disable-warning=ExperimentalWarning "%SERVIDOR%" >> "%BASE%\datos\registro.log" 2>&1
