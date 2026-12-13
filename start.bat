@echo off
chcp 65001 >nul
set NODE_NO_WARNINGS=1
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 未检测到 Node.js，请先安装 Node.js 后重试。
  pause
  exit /b 1
)
node scripts/launch.mjs
if errorlevel 1 (
  echo.
  echo 启动遇到问题，请查看上方提示或 data\server.log。
  pause
  exit /b 1
)
