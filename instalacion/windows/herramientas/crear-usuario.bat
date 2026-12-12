@echo off
setlocal EnableExtensions
set "BASE=%~dp0.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
set "ARCHIVO_CONFIG=%BASE%\config.env"
set "NODE=node"
if exist "%BASE%\node\node.exe" set "NODE=%BASE%\node\node.exe"
REM Crea un usuario del sistema (pide la contrasena).
set "USUARIO="
set "NOMBRE="
set /p "USUARIO=Usuario (sin espacios, por ejemplo sfernandez): "
set /p "NOMBRE=Nombre completo: "
"%NODE%" --disable-warning=ExperimentalWarning "%BASE%\app\backend\src\cli.js" crear-usuario "%USUARIO%" "%NOMBRE%"
