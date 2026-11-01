@echo off
REM Detiene el sistema (solo los procesos de Node que ejecutan servidor.js).
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -like '*servidor.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
if errorlevel 1 (
  echo No se pudo usar PowerShell. Cierre el proceso node.exe desde el Administrador de tareas.
) else (
  echo Sistema detenido.
)
