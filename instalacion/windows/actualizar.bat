@echo off
setlocal EnableExtensions
REM Instala esta version sobre una instalacion existente. Uso: actualizar.bat [carpeta]
set "ORIGEN=%~dp0"
set "BASE=%~1"
if "%BASE%"=="" set "BASE=C:\ControlAsistencia"
if not exist "%BASE%\app" (
  echo No hay una instalacion en %BASE%. Use instalar.bat
  pause & exit /b 1
)
echo  1/4 Deteniendo el sistema...
call "%BASE%\herramientas\detener.bat"
timeout /t 2 >nul
echo  2/4 Respaldando la base de datos...
call "%BASE%\herramientas\respaldar.bat" antes-de-actualizar
if errorlevel 1 (
  echo No se pudo respaldar. No se actualizara.
  pause & exit /b 1
)
echo  3/4 Copiando la nueva version (la anterior queda en app-anterior)...
if exist "%BASE%\app-anterior" rmdir /s /q "%BASE%\app-anterior"
move "%BASE%\app" "%BASE%\app-anterior" >nul
robocopy "%ORIGEN%app" "%BASE%\app" /E /NFL /NDL /NJH /NJS /NP >nul
robocopy "%ORIGEN%herramientas" "%BASE%\herramientas" /E /NFL /NDL /NJH /NJS /NP >nul
echo  4/4 Iniciando...
start "" wscript "%BASE%\herramientas\iniciar-oculto.vbs"
timeout /t 5 >nul
call "%BASE%\herramientas\version.bat"
call "%BASE%\herramientas\abrir.bat"
echo  Actualizacion terminada. Si algo falla, ejecute herramientas\revertir.bat
pause
