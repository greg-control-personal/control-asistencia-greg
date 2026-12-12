@echo off
setlocal EnableExtensions
set "BASE=%~dp0.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
set "ARCHIVO_CONFIG=%BASE%\config.env"
set "NODE=node"
if exist "%BASE%\node\node.exe" set "NODE=%BASE%\node\node.exe"
REM Modo demostracion con datos ficticios (para la PC de pruebas o para mostrar al docente).
set "CLI=%BASE%\app\backend\src\cli.js"
set "SERVIDOR=%BASE%\app\backend\src\servidor.js"
"%NODE%" --disable-warning=ExperimentalWarning "%CLI%" esperar 1
if not errorlevel 1 (
  echo  El sistema ya esta abierto en esta PC. Cierrelo con herramientas\detener.bat y vuelva a intentar.
  pause & exit /b 1
)
set "CARPETA_DATOS=%BASE%\datos-demo-local"
start "Demostracion" "%NODE%" --disable-warning=ExperimentalWarning "%SERVIDOR%" --demo --reiniciar
call "%BASE%\herramientas\abrir.bat"
