@echo off
cd /d "%~dp0"
if not exist "cloudflared.exe" (
  echo [!] Khong thay cloudflared.exe. Hay chay setup-vps-windows.ps1 hoac tai tu GitHub Cloudflare!
  pause
  exit /b 1
)

set "CF_TUNNEL_TOKEN="
if exist ".env" (
  for /f "usebackq tokens=1,* delims==" %%A in (".env") do (
    if /I "%%A"=="CLOUDFLARE_TUNNEL_TOKEN" set "CF_TUNNEL_TOKEN=%%B"
  )
)

if defined CF_TUNNEL_TOKEN (
  echo [*] Dang mo Cloudflare Named Tunnel co dinh theo CLOUDFLARE_TUNNEL_TOKEN trong .env...
  cloudflared.exe tunnel --no-autoupdate run --token "%CF_TUNNEL_TOKEN%"
) else (
  echo [*] Chua dat CLOUDFLARE_TUNNEL_TOKEN trong .env -> mo Quick Tunnel tam thoi...
  echo [*] Gan CLOUDFLARE_TUNNEL_TOKEN de dung ten mien co dinh (VD: DigitalPlat FreeDomain qua Cloudflare)!
  cloudflared.exe tunnel --no-autoupdate --url http://localhost:10000
)
pause
