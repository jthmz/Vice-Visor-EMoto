@echo off
setlocal
echo Vice Visor E-Moto / Install Garage presets
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "%~dp0E-Moto.ps1" -Action Install
set "result=%ERRORLEVEL%"
if not "%result%"=="0" echo Review the message above or see README.md for manual steps.
pause
exit /b %result%
