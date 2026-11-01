@echo off
setlocal EnableExtensions
set "BASE=%~dp0.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
set "ARCHIVO_CONFIG=%BASE%\config.env"
set "NODE=node"
if exist "%BASE%\node\node.exe" set "NODE=%BASE%\node\node.exe"
REM Abre el sistema como una ventana propia de Microsoft Edge (sin barra de direcciones).
set "PUERTO=3000"
set "NOMBRE_LOCAL=localhost"
for /f "usebackq tokens=1,* delims==" %%a in ("%ARCHIVO_CONFIG%") do (
  if /i "%%a"=="PUERTO" set "PUERTO=%%b"
  if /i "%%a"=="NOMBRE_LOCAL" set "NOMBRE_LOCAL=%%b"
)
set "URL=http://%NOMBRE_LOCAL%:%PUERTO%"
if "%PUERTO%"=="80" set "URL=http://%NOMBRE_LOCAL%"
start "" msedge --app=%URL% 2>nul || start "" %URL%
