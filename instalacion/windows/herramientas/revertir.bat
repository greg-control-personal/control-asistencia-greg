@echo off
setlocal
REM Vuelve a la version anterior (app-anterior). La base de datos NO se toca:
REM si la nueva version cambio el esquema, restaure tambien el respaldo "antes-de-actualizar" (ver docs/despliegue.md).
set "BASE=%~dp0.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
if not exist "%BASE%\app-anterior" ( echo No hay version anterior guardada. & pause & exit /b 1 )
call "%BASE%\herramientas\detener.bat"
timeout /t 2 >nul
if exist "%BASE%\app-fallida" rmdir /s /q "%BASE%\app-fallida"
move "%BASE%\app" "%BASE%\app-fallida" >nul
move "%BASE%\app-anterior" "%BASE%\app" >nul
start "" wscript "%BASE%\herramientas\iniciar-oculto.vbs"
echo Se volvio a la version anterior.
pause
