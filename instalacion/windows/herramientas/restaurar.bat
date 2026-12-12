@echo off
setlocal EnableExtensions
set "BASE=%~dp0.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
set "ARCHIVO_CONFIG=%BASE%\config.env"
set "NODE=node"
if exist "%BASE%\node\node.exe" set "NODE=%BASE%\node\node.exe"
REM Vuelve la base de datos a un respaldo anterior. Muestra la lista, pide confirmacion y guarda la base actual.
echo.
echo  RESTAURAR UN RESPALDO
echo  Se cerrara el sistema mientras dura la restauracion.
echo.
call "%BASE%\herramientas\detener.bat"
ping -n 3 127.0.0.1 >nul
"%NODE%" --disable-warning=ExperimentalWarning "%BASE%\app\backend\src\cli.js" restaurar %1
set "RESULTADO=%ERRORLEVEL%"
echo.
call "%BASE%\herramientas\abrir.bat"
pause
exit /b %RESULTADO%
