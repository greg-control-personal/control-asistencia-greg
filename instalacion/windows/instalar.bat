@echo off
setlocal EnableExtensions
REM Primera instalacion. Uso: instalar.bat [carpeta]   (por defecto C:\ControlAsistencia)
set "ORIGEN=%~dp0"
set "BASE=%~1"
if "%BASE%"=="" set "BASE=C:\ControlAsistencia"
echo.
echo  Instalando el Sistema de Control Interno de Asistencia en %BASE%
echo.

REM --- 1. El paquete tiene que estar completo ---
if not exist "%ORIGEN%app\backend\src\servidor.js" goto incompleto
if not exist "%ORIGEN%app\backend\public\app.js" goto incompleto
if not exist "%ORIGEN%herramientas\iniciar.bat" goto incompleto
if exist "%BASE%\app\backend\src\servidor.js" (
  echo  Ya existe una instalacion en %BASE%. Para una version nueva use actualizar.bat
  goto error
)
mkdir "%BASE%\datos" 2>nul
if not exist "%BASE%\datos" (
  echo  No se pudo crear %BASE%. Pruebe con:
  echo    instalar.bat "%USERPROFILE%\ControlAsistencia"
  goto error
)

REM --- 2. Node.js (antes de copiar el programa) ---
if exist "%ORIGEN%node" robocopy "%ORIGEN%node" "%BASE%\node" /E /NFL /NDL /NJH /NJS /NP >nul
REM El ZIP de nodejs.org trae una carpeta adentro (node-v22...-win-x64): se sube su contenido un nivel.
if not exist "%BASE%\node\node.exe" for /d %%D in ("%BASE%\node\node-v*") do if exist "%%D\node.exe" robocopy "%%D" "%BASE%\node" /E /MOVE /NFL /NDL /NJH /NJS /NP >nul
set "NODE=node"
if exist "%BASE%\node\node.exe" set "NODE=%BASE%\node\node.exe"
"%NODE%" --version >nul 2>&1
if errorlevel 1 (
  echo  FALTA Node.js. Opciones:
  echo   a^) Que TI instale Node.js LTS desde nodejs.org, o
  echo   b^) Descargar el ZIP de Node.js para Windows ^(sin instalador^) y descomprimirlo en %BASE%\node
  echo  Luego ejecute de nuevo este instalador.
  goto error
)
"%NODE%" -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)"
if errorlevel 1 (
  echo  La version de Node.js de esta PC es muy antigua. Se necesita la 22.13 o superior.
  echo  Descargue el ZIP de Node.js LTS y descomprimalo en %BASE%\node, o pida a TI que la actualice.
  goto error
)

REM --- 3. Programa ---
robocopy "%ORIGEN%app" "%BASE%\app" /E /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 goto nocopio
robocopy "%ORIGEN%herramientas" "%BASE%\herramientas" /E /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 goto nocopio
if not exist "%BASE%\app\backend\src\servidor.js" goto nocopio
if not exist "%BASE%\config.env" copy "%BASE%\herramientas\config.env.plantilla" "%BASE%\config.env" >nul
echo  - Programa copiado y verificado.

REM --- 4. Usuario (si ya hay uno de una instalacion anterior, se conserva) ---
set "ARCHIVO_CONFIG=%BASE%\config.env"
set "INTENTOS=0"
:usuario
"%NODE%" --disable-warning=ExperimentalWarning "%BASE%\app\backend\src\cli.js" hay-usuarios
if not errorlevel 1 goto conusuario
set /a INTENTOS+=1
if %INTENTOS% GTR 3 (
  echo  No se creo el usuario. Puede crearlo despues con herramientas\crear-usuario.bat
  goto error
)
echo.
echo  Cree el usuario de la responsable del area:
call "%BASE%\herramientas\crear-usuario.bat"
goto usuario
:conusuario

REM --- 5. Accesos e inicio ---
call "%BASE%\herramientas\activar-inicio-automatico.bat"
call "%BASE%\herramientas\crear-acceso-directo.bat"
call "%BASE%\herramientas\abrir.bat"
if errorlevel 1 goto error
echo.
echo  Instalacion terminada y verificada. Use el acceso "Control de asistencia" del escritorio.
pause
exit /b 0

:incompleto
echo  Este instalador no esta completo: falta la carpeta "app" o la interfaz a su lado.
echo  - Si lo abrio desde dentro del ZIP: descomprima primero TODO el archivo y abra el instalar.bat de esa carpeta.
echo  - Si lo abrio desde el repositorio: arme el paquete con   cd backend ^&^& npm run empaquetar
goto error
:nocopio
echo  No se pudo copiar el programa a %BASE%. Revise el espacio en disco, los permisos y el antivirus.
:error
echo.
echo  LA INSTALACION NO SE COMPLETO.
pause
exit /b 1
