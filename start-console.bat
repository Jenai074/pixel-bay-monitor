@echo off
chcp 65001 >nul
set NODE_NO_WARNINGS=1
cd /d "%~dp0"
echo 正在前台调试模式启动「海湾城 · 微缩像素景观监控」...
echo 服务就绪后将自动用本地浏览器打开，按 Ctrl+C 可退出。
echo.
node server/index.mjs --open
pause
