@echo off
cd /d "%~dp0"
echo ==========================================
echo   schoolbus-dispatch demo launcher
echo ==========================================
if not exist "server\dist\index.js" (
  echo [1/3] Building project...
  call npm run build
)
echo [2/3] Starting backend on 127.0.0.1:3000 ...
start "schoolbus-server" cmd /c "npm --prefix server start"
timeout /t 3 /nobreak >nul
echo [3/3] Opening public HTTPS tunnel...
echo Keep this window open during the demo.
echo Admin:  https://.../         (paste the URL printed below)
echo Driver: https://.../driver/  (paste the URL printed below)
echo.
ssh -o StrictHostKeyChecking=accept-new -R 80:localhost:3000 serveo.net
echo.
echo Tunnel closed.
pause
