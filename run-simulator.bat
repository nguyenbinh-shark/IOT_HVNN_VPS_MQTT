@echo off
title SIM STM32 - Thiet bi mo phong rieng
cd /d "%~dp0"
echo ========================================================
echo   KHOI DONG THIET BI AO (STM32 + 4G SIMULATOR)
echo   ID rieng: SIMULATOR_DEVICE_ID, mac dinh sim_stm32_local_01
echo   Khong su dung DEFAULT_DEVICE_ID cua tram that
echo   Ket noi toi: EMQX Cloud (TLS Port 8883)
echo ========================================================
echo.
if not exist "backend\.venv\Scripts\python.exe" (
  echo [!] Chua tim thay Python .venv tai backend\.venv
  pause
  exit /b 1
)

"backend\.venv\Scripts\python.exe" backend\simulate_stm32.py %*
pause
