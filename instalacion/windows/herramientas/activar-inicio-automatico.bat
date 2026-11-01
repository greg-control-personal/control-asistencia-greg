@echo off
setlocal
REM Hace que el sistema se inicie al entrar a Windows con ESTE usuario (no requiere administrador).
set "BASE=%~dp0.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
set "INICIO=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
> "%INICIO%\ControlAsistencia.vbs" echo CreateObject("WScript.Shell").Run """%BASE%\herramientas\iniciar-oculto.vbs""", 0, False
if exist "%INICIO%\ControlAsistencia.vbs" (echo Inicio automatico activado.) else (echo No se pudo activar el inicio automatico.)
