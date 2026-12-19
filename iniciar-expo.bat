@echo off
REM Abre el sistema en modo EXPOSICION: datos ficticios con ejemplos en todos los modulos.
REM Cada vez que se abre, la demo vuelve a empezar desde cero. Para cerrarlo, cierre esta ventana.
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo No se encontro Node.js. Instale Node.js 22 o superior desde nodejs.org.
  pause
  exit /b 1
)
if not exist "backend\public\app.js" (
  echo Compilando la interfaz por primera vez...
  pushd frontend
  if not exist node_modules call npm install
  call node build.mjs
  popd
)
if not exist "backend\public\app.js" (
  echo No se pudo compilar la interfaz. Revise los mensajes de arriba.
  pause
  exit /b 1
)
echo.
echo Abriendo http://127.0.0.1:3000  -  usuario: demo  -  contrasena: demo1234
echo Para cerrar el sistema, cierre esta ventana.
echo.
start "" cmd /c "timeout /t 4 /nobreak >nul & start http://127.0.0.1:3000"
node backend\src\servidor.js --demo --reiniciar --expo
pause
