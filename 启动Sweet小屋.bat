@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo    Sweet 异地恋专属小屋 - 本地启动中...
echo ============================================
echo.
echo 默认恋爱暗号：520（可在「小屋设置」中修改）
echo 正在为您打开浏览器：http://localhost:5200
echo 关闭此黑框即可停止服务。
echo.
start "" "http://localhost:5200"
call .\node_modules\.bin\tsx.cmd src/server/node-entry.ts
pause
