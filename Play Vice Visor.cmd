@echo off
setlocal DisableDelayedExpansion
if not exist "%LOCALAPPDATA%\ViceVisor\ViceVisor-Launch.exe" (
    echo Run Start Here.cmd and choose Vice Visor + VODKA first.
    pause
    exit /b 1
)
start "" /D "%LOCALAPPDATA%\ViceVisor" "%LOCALAPPDATA%\ViceVisor\ViceVisor-Launch.exe" --home
exit /b %ERRORLEVEL%
