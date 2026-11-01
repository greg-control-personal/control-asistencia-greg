@echo off
REM REQUIERE ADMINISTRADOR (lo ejecuta TI): permite abrir el sistema como http://controlinterno
net session >nul 2>&1
if errorlevel 1 (
  echo Ejecute este archivo con clic derecho, "Ejecutar como administrador".
  pause & exit /b 1
)
set "HOSTS=%SystemRoot%\System32\drivers\etc\hosts"
findstr /i /c:"controlinterno" "%HOSTS%" >nul && (echo El nombre ya estaba configurado. & pause & exit /b 0)
>> "%HOSTS%" echo 127.0.0.1    controlinterno
echo Listo. Ahora edite config.env y cambie NOMBRE_LOCAL=controlinterno
pause
