@echo off
setlocal
REM Muestra por que no inicio el sistema (lo abre abrir.bat).
set "BASE=%~dp0.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
echo.
echo  El sistema no inicio. Estos son los ultimos mensajes del registro:
echo.
powershell -NoProfile -Command "Get-Content -LiteralPath ($env:BASE + '\datos\registro.log') -Tail 15 -Encoding UTF8"
echo.
echo  Registro completo: %BASE%\datos\registro.log
pause
exit
