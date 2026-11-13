# Script cai dat tu dong Tomato IoT MQTT Backend tren VPS Windows 10
# Chay trong PowerShell tren VPS: powershell -ExecutionPolicy Bypass -File .\setup-vps-windows.ps1

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Write-Host "=== CAI DAT TOMATO IOT MQTT + FASTAPI BACKEND TREN VPS ===" -ForegroundColor Cyan

# 1. Kiem tra Python
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    Write-Host "[!] Chua thay Python. Dang thu cai qua winget..." -ForegroundColor Yellow
    if (Get-Command winget -ErrorAction SilentlyContinue) {
        winget install --id Python.Python.3.12 -e --source winget --accept-package-agreements --accept-source-agreements
        Write-Host "[!] Cai Python xong. Hay mo lai cua so PowerShell moi va chay lai script nay." -ForegroundColor Yellow
        exit 0
    } else {
        Write-Error "Khong tim thay Python hoac winget. Hay tai Python 3.12 tu https://www.python.org/downloads/windows/ (nho tich Add python.exe to PATH)."
    }
}

$pyVer = python --version
Write-Host "[OK] Phat hien: $pyVer" -ForegroundColor Green

# 2. Tao moi truong ao .venv va cai thu vien
if (-not (Test-Path ".venv")) {
    Write-Host "[*] Dang tao moi truong ao .venv..."
    python -m venv .venv
}

Write-Host "[*] Dang cai dat thu vien tu requirements.txt..."
& .\.venv\Scripts\python.exe -m pip install --upgrade pip
& .\.venv\Scripts\pip.exe install -r requirements.txt

# 3. Tao file .env tu .env.example va sinh JWT_SECRET ngau nhien (UTF-8 khong BOM)
if (-not (Test-Path ".env")) {
    Write-Host "[*] Dang khoi tao file .env tu .env.example..."
    $envContent = [System.IO.File]::ReadAllText((Join-Path $PWD ".env.example"), [System.Text.Encoding]::UTF8)
    $bytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $jwtSecret = ($bytes | ForEach-Object { $_.ToString("x2") }) -join ""
    $envContent = $envContent -replace "CHANGE_ME_TO_RANDOM_64_CHAR_HEX", $jwtSecret
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText((Join-Path $PWD ".env"), $envContent, $utf8NoBom)
    Write-Host "[OK] Da tao .env voi JWT_SECRET ngau nhien. Hay mo .env dien MQTT_USERNAME / MQTT_PASSWORD!" -ForegroundColor Yellow
} else {
    Write-Host "[OK] Da co file .env san, giu nguyen cau hinh cu." -ForegroundColor Green
}

# 4. Tai cloudflared.exe (giup VPS IP NAT mo HTTPS/WSS tunnel cong khai mien phi)
if (-not (Test-Path "cloudflared.exe")) {
    Write-Host "[*] Dang tai cloudflared-windows-amd64.exe (cho VPS IP NAT)..."
    try {
        Invoke-WebRequest -Uri "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile "cloudflared.exe" -UseBasicParsing
        Write-Host "[OK] Da tai xong cloudflared.exe" -ForegroundColor Green
    } catch {
        Write-Host "[!] Khong tu tai duoc cloudflared.exe: $($_.Exception.Message). Hay tai thu cong tu GitHub Cloudflare." -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "=== HOAN TAT CAI DAT ===" -ForegroundColor Green
Write-Host "Buoc tiep theo:"
Write-Host "  1. Mo file .env dien MQTT_USERNAME, MQTT_PASSWORD (va CLOUDFLARE_TUNNEL_TOKEN neu dung ten mien co dinh)."
Write-Host "  2. Chay .\start-backend.bat de bat FastAPI + MQTT (port 10000)."
Write-Host "  3. Chay .\start-tunnel.bat de mo Cloudflare Tunnel."
