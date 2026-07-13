@echo off
REM ============================================================
REM  MetaCookbook MVP 演示 — Mock Server 一键启动
REM ============================================================
REM
REM 用途：演示 OCR 端到端识别时，先在 host 上启动这个 mock server
REM       模拟 AGC Cloud Functions 容器（转发到百度云 OCR）
REM
REM 端口：18090（模拟器通过 10.0.2.2:18090 访问 host）
REM
REM 启动方式：双击本文件 / 命令行运行 ./start-mock-server.bat
REM 停止方式：Ctrl+C
REM
REM 注意：仅在演示/调试时使用。生产环境会切换到真实 AGC 网关
REM       （设置 AGC_EMULATOR_URL = null）
REM ============================================================

setlocal

REM 进入脚本所在目录的上一级（backend/）
cd /d "%~dp0\.."

echo.
echo ============================================================
echo  MetaCookbook Mock Server
echo  Listening on http://127.0.0.1:18090
echo  Emulator URL: http://10.0.2.2:18090
echo ============================================================
echo.
echo  按 Ctrl+C 停止服务
echo.

node scripts\agc-mock-server.mjs

endlocal
