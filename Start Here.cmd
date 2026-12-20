@echo off
setlocal DisableDelayedExpansion
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -STA -NoLogo -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "%~dp0tools\Bike-Setup.ps1"
if errorlevel 1 (
    echo Setup could not open. Extract the ZIP fully and check START-HERE.txt.
    pause
    exit /b 1
)
exit /b 0
