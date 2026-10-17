@echo off
setlocal
cd /d "%~dp0"
if not exist "work\tools\cloudflared.exe" (
  echo The local cloudflared download is missing.
  echo See docs\SHARING.md for the official download and setup steps.
  pause
  exit /b 1
)
echo Field Club - temporary online sharing
echo.
echo The game server must already be running at http://127.0.0.1:3000
echo Start it first using Launch Game.cmd, or npm run build then npm start.
echo.
echo A temporary HTTPS trycloudflare.com URL will appear below.
echo Share that URL with your friends, then use the same private room code.
echo Keep both the game server and this terminal open while playing.
echo Anyone with the URL can open the game.
echo The URL changes on each launch and stops when this process closes.
echo Press Ctrl+C to stop sharing.
echo.
"work\tools\cloudflared.exe" tunnel --protocol http2 --url http://127.0.0.1:3000 --no-autoupdate
echo.
echo Online sharing has stopped.
pause
