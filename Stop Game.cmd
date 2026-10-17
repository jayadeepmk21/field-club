@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop-game.ps1"
echo Close any game terminals you started manually as well.
pause
