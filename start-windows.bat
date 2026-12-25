@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo 未检测到 Node.js。请先安装 Node.js 24 或更高版本：https://nodejs.org
  start "" "https://nodejs.org"
  echo.
  pause
  exit /b 1
)

node scripts\launch.mjs
if errorlevel 1 (
  echo.
  echo 启动失败，请查看上面的错误提示。
  pause
  exit /b 1
)

endlocal
