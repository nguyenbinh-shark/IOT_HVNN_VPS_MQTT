@echo off
title Thiet Bi Ao - Gia Lap STM32 + 4G MQTT
cd /d "%~dp0"
echo ========================================================
echo   KHOI DONG THIET BI AO (STM32 + 4G SIMULATOR)
echo   Ket noi toi: EMQX Cloud (TLS Port 8883)
echo ========================================================
echo.
if not exist "backend\.venv\Scripts\python.exe" (
  echo [!] Chua tim thay Python .venv tai backend\.venv
  pause
  exit /b 1
)

"backend\.venv\Scripts\python.exe" backend\simulate_stm32.py
pause
