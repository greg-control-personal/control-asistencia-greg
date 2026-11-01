@echo off
setlocal
REM Crea en el escritorio el acceso "Control de asistencia".
set "BASE=%~dp0.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\Control de asistencia.lnk'); $s.TargetPath='%BASE%\herramientas\abrir.bat'; $s.WindowStyle=7; $s.IconLocation='%SystemRoot%\System32\shell32.dll,165'; $s.Save()"
if errorlevel 1 (
  copy "%BASE%\herramientas\abrir.bat" "%USERPROFILE%\Desktop\Control de asistencia.bat" >nul
  echo Acceso directo creado como archivo .bat en el escritorio.
) else (
  echo Acceso directo creado en el escritorio.
)
