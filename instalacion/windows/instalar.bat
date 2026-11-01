@echo off
setlocal EnableExtensions
REM Primera instalacion. Uso: instalar.bat [carpeta]   (por defecto C:\ControlAsistencia)
set "ORIGEN=%~dp0"
set "BASE=%~1"
if "%BASE%"=="" set "BASE=C:\ControlAsistencia"
echo.
echo  Instalando el Sistema de Control Interno de Asistencia en %BASE%
echo.
if exist "%BASE%\app" (
  echo Ya existe una instalacion en %BASE%. Para una version nueva use actualizar.bat
  pause & exit /b 1
)
mkdir "%BASE%\datos" 2>nul
if not exist "%BASE%\datos" (
  echo No se pudo crear %BASE%. Pruebe con:  instalar.bat "%USERPROFILE%\ControlAsistencia"
  pause & exit /b 1
)
robocopy "%ORIGEN%app" "%BASE%\app" /E /NFL /NDL /NJH /NJS /NP >nul
robocopy "%ORIGEN%herramientas" "%BASE%\herramientas" /E /NFL /NDL /NJH /NJS /NP >nul
if exist "%ORIGEN%node\node.exe" robocopy "%ORIGEN%node" "%BASE%\node" /E /NFL /NDL /NJH /NJS /NP >nul
if not exist "%BASE%\config.env" (
  copy "%BASE%\herramientas\config.env.plantilla" "%BASE%\config.env" >nul
  >> "%BASE%\config.env" echo CARPETA_DATOS=%BASE%\datos
)
set "NODE=node"
if exist "%BASE%\node\node.exe" set "NODE=%BASE%\node\node.exe"
"%NODE%" --version >nul 2>&1
if errorlevel 1 (
  echo.
  echo  FALTA Node.js. Opciones:
  echo   a^) Que TI instale Node.js LTS desde nodejs.org, o
  echo   b^) Descargar el ZIP de Node.js para Windows ^(sin instalador^) y descomprimirlo en %BASE%\node
  echo  Luego ejecute de nuevo este instalador.
  rmdir /s /q "%BASE%\app" 2>nul
  pause & exit /b 1
)
echo  - Programa copiado.
echo.
echo  Cree el usuario de la responsable del area:
call "%BASE%\herramientas\crear-usuario.bat"
call "%BASE%\herramientas\activar-inicio-automatico.bat"
call "%BASE%\herramientas\crear-acceso-directo.bat"
start "" wscript "%BASE%\herramientas\iniciar-oculto.vbs"
timeout /t 5 >nul
call "%BASE%\herramientas\abrir.bat"
echo.
echo  Instalacion terminada. Use el acceso "Control de asistencia" del escritorio.
pause
