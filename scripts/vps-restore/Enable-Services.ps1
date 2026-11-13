[CmdletBinding()]
param([switch]$StartMosquitto)
$ErrorActionPreference = 'Stop'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
if (-not ([Security.Principal.WindowsPrincipal]$identity).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Run as Administrator.' }
if (Get-NetTCPConnection -LocalPort 10000 -State Listen -ErrorAction SilentlyContinue) { throw 'Port 10000 is already in use; inspect the existing backend before starting another.' }
if ($StartMosquitto) {
    Set-Service -Name mosquitto -StartupType Automatic
    Start-Service -Name mosquitto
}
Enable-ScheduledTask -TaskName TomatoBackend | Out-Null
Start-ScheduledTask -TaskName TomatoBackend
$healthy = $false
for ($attempt = 0; $attempt -lt 30; $attempt++) {
    try {
        $result = Invoke-RestMethod -Uri 'http://127.0.0.1:10000/health' -TimeoutSec 2
        if ($result.status -eq 'healthy') { $healthy = $true; break }
    } catch { }
    Start-Sleep -Seconds 1
}
if (-not $healthy) { throw 'Backend health check failed. Inspect the backend before starting the tunnel.' }
Set-Service -Name Cloudflared -StartupType Automatic
Start-Service -Name Cloudflared
Write-Host "Backend healthy. MQTT connected: $($result.mqtt_connected). Verify the public HTTPS URL and new telemetry separately."
