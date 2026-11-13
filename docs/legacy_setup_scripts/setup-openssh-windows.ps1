# Cai dat va bat OpenSSH Server tren VPS Windows 10 de ket noi VS Code Remote-SSH
# Mo PowerShell (Run as Administrator) tai thu muc backend\ va chay:
#   powershell -ExecutionPolicy Bypass -File .\setup-openssh-windows.ps1

$ErrorActionPreference = "Stop"
Write-Host "=== CAI DAT OPENSSH SERVER TREN VPS WINDOWS 10 ===" -ForegroundColor Cyan

# 1. Cai OpenSSH Server (tinh nang co san cua Windows 10)
$cap = Get-WindowsCapability -Online | Where-Object Name -like "OpenSSH.Server*" | Select-Object -First 1
if (-not $cap) {
    Write-Error "Khong tim thay goi OpenSSH.Server tren he dieu hanh nay."
}
if ($cap.State -ne "Installed") {
    Write-Host "[*] Dang cai dat $($cap.Name) (can ket noi Internet)..."
    Add-WindowsCapability -Online -Name $cap.Name | Out-Null
    Write-Host "[OK] Da cai xong $($cap.Name)." -ForegroundColor Green
} else {
    Write-Host "[OK] $($cap.Name) da duoc cai san." -ForegroundColor Green
}

# 2. Bat dich vu sshd tu khoi dong cung Windows
Write-Host "[*] Cau hinh dich vu sshd chay tu dong..."
Set-Service -Name sshd -StartupType Automatic
Start-Service sshd

if (Get-Service -Name ssh-agent -ErrorAction SilentlyContinue) {
    Set-Service -Name ssh-agent -StartupType Automatic
    Start-Service ssh-agent
}

# 3. Mo Firewall cong TCP 22 cho ket noi tu Cloudflare Tunnel / Tailscale / LAN
if (-not (Get-NetFirewallRule -Name "OpenSSH-Server-In-TCP" -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -Name "OpenSSH-Server-In-TCP" `
        -DisplayName "OpenSSH Server (sshd)" `
        -Enabled True `
        -Direction Inbound `
        -Protocol TCP `
        -Action Allow `
        -LocalPort 22 | Out-Null
    Write-Host "[OK] Da tao rule Firewall mo cong 22." -ForegroundColor Green
} else {
    Enable-NetFirewallRule -Name "OpenSSH-Server-In-TCP"
    Write-Host "[OK] Rule Firewall cong 22 da duoc bat." -ForegroundColor Green
}

# 4. Kiem tra cong 22 dang lang nghe
$listening = Get-NetTCPConnection -LocalPort 22 -State Listen -ErrorAction SilentlyContinue
if ($listening) {
    Write-Host "[OK] OpenSSH Server dang lang nghe tai cong 22." -ForegroundColor Green
} else {
    Write-Host "[!] Chua thay tien trinh lang nghe cong 22, hay kiem tra dich vu sshd." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Buoc tiep theo (vi VPS dung IP NAT):" -ForegroundColor Cyan
Write-Host "  - Cach 1 (Cloudflare Tunnel): them Public Hostname ssh.<ten-mien-digitalplat> -> SSH localhost:22"
Write-Host "  - Cach 2 (Tailscale - don gian nhat): cai Tailscale tren VPS va may ca nhan, roi SSH vao IP 100.x.y.z"
