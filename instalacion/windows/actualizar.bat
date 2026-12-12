@echo off
setlocal EnableExtensions
REM Instala esta version sobre una instalacion existente. Uso: actualizar.bat [carpeta]
set "ORIGEN=%~dp0"
set "BASE=%~1"
if "%BASE%"=="" set "BASE=C:\ControlAsistencia"

REM Nada de la instalacion se toca hasta tener la version nueva copiada y verificada.
if not exist "%ORIGEN%app\backend\src\servidor.js" goto incompleto
if not exist "%ORIGEN%app\backend\public\app.js" goto incompleto
if not exist "%ORIGEN%herramientas\iniciar.bat" goto incompleto
if not exist "%BASE%\app\backend\src\servidor.js" (
  echo  No hay un programa instalado en %BASE%.
  echo  Use instalar.bat: si ya habia datos en %BASE%\datos, se conservan.
  goto error
)
echo  1/5 Copiando la nueva version...
if exist "%BASE%\app-nueva" rmdir /s /q "%BASE%\app-nueva"
robocopy "%ORIGEN%app" "%BASE%\app-nueva" /E /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 goto nocopio
if not exist "%BASE%\app-nueva\backend\src\servidor.js" goto nocopio
echo  2/5 Deteniendo el sistema...
call "%BASE%\herramientas\detener.bat"
ping -n 3 127.0.0.1 >nul
echo  3/5 Respaldando la base de datos...
call "%BASE%\herramientas\respaldar.bat" antes-de-actualizar
if errorlevel 1 (
  echo  No se pudo respaldar. No se actualizo nada.
  goto reanudar
)
echo  4/5 Cambiando de version (la anterior queda en app-anterior)...
if exist "%BASE%\app-anterior" rmdir /s /q "%BASE%\app-anterior"
move "%BASE%\app" "%BASE%\app-anterior" >nul
if exist "%BASE%\app" (
  echo  No se pudo reemplazar el programa: hay archivos en uso. No se actualizo nada.
  goto reanudar
)
move "%BASE%\app-nueva" "%BASE%\app" >nul
if not exist "%BASE%\app\backend\src\servidor.js" (
  echo  No se pudo colocar la version nueva. Se vuelve a la anterior.
  move "%BASE%\app-anterior" "%BASE%\app" >nul
  goto reanudar
)
robocopy "%ORIGEN%herramientas" "%BASE%\herramientas" /E /NFL /NDL /NJH /NJS /NP >nul
if exist "%ORIGEN%node\node.exe" robocopy "%ORIGEN%node" "%BASE%\node" /E /NFL /NDL /NJH /NJS /NP >nul
echo  5/5 Iniciando...
call "%BASE%\herramientas\abrir.bat"
if errorlevel 1 (
  echo  La version nueva no inicio. Para volver a la anterior ejecute herramientas\revertir.bat
  goto error
)
call "%BASE%\herramientas\version.bat"
echo.
echo  Actualizacion terminada y verificada.
pause
exit /b 0

:incompleto
echo  Este actualizador no esta completo: falta la carpeta "app" o la interfaz a su lado.
echo  - Si lo abrio desde dentro del ZIP: descomprima primero TODO el archivo y abra el actualizar.bat de esa carpeta.
echo  - Si lo abrio desde el repositorio: arme el paquete con   cd backend ^&^& npm run empaquetar
goto error
:nocopio
echo  No se pudo copiar la version nueva. Revise el espacio en disco, los permisos y el antivirus.
:error
echo.
echo  LA ACTUALIZACION NO SE COMPLETO. La instalacion y los datos anteriores no se tocaron, salvo que arriba diga otra cosa.
pause
exit /b 1
:reanudar
if exist "%BASE%\app-nueva" rmdir /s /q "%BASE%\app-nueva"
start "" wscript "%BASE%\herramientas\iniciar-oculto.vbs"
goto error
