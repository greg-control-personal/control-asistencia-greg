@echo off
setlocal EnableExtensions
set "BASE=%~dp0.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
set "ARCHIVO_CONFIG=%BASE%\config.env"
set "NODE=node"
if exist "%BASE%\node\node.exe" set "NODE=%BASE%\node\node.exe"
REM Abre el sistema como una ventana propia de Microsoft Edge (sin barra de direcciones).
REM Si todavia no responde, lo inicia y espera: la primera vez puede tardar varios segundos.
set "PUERTO=3000"
set "NOMBRE_LOCAL=localhost"
for /f "usebackq tokens=1,* delims==" %%a in ("%ARCHIVO_CONFIG%") do (
  if /i "%%a"=="PUERTO" set "PUERTO=%%b"
  if /i "%%a"=="NOMBRE_LOCAL" set "NOMBRE_LOCAL=%%b"
)
set "URL=http://%NOMBRE_LOCAL%:%PUERTO%"
if "%PUERTO%"=="80" set "URL=http://%NOMBRE_LOCAL%"
set "CLI=%BASE%\app\backend\src\cli.js"
"%NODE%" --disable-warning=ExperimentalWarning "%CLI%" esperar 1
if not errorlevel 1 goto listo
echo  Iniciando el sistema, espere un momento...
start "" wscript "%BASE%\herramientas\iniciar-oculto.vbs"
"%NODE%" --disable-warning=ExperimentalWarning "%CLI%" esperar 45
if not errorlevel 1 goto listo
start "El sistema no inicio" "%BASE%\herramientas\mostrar-error.bat"
exit /b 1
:listo
if defined SIN_NAVEGADOR exit /b 0
start "" msedge --app=%URL% 2>nul || start "" %URL%
exit /b 0
