@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo [!] Chua thay .venv. Xem huong dan tao moi truong trong backend\README.md.
  pause
  exit /b 1
)
echo [*] Dang khoi dong Tomato MQTT + FastAPI Backend tren cong 10000...
".venv\Scripts\python.exe" -m uvicorn main:app --host 0.0.0.0 --port 10000
pause
