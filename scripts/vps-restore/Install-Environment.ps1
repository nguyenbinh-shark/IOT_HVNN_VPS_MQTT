[CmdletBinding()]
param(
    [ValidateSet('Local', 'VPS')][string]$Mode = 'Local',
    [string]$PythonExe = ''
)
$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'Verify-Package.ps1')

function Native-Checked([string]$Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Command failed: $Program (exit $LASTEXITCODE)" }
}

if ($Mode -eq 'VPS') {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    if (-not ([Security.Principal.WindowsPrincipal]$identity).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Run PowerShell as Administrator for VPS restoration.'
    }
    $target = 'C:\backend'
    $runtime = 'C:\TomatoRuntime\Python312'
    foreach ($path in @($target, 'C:\Program Files\mosquitto', 'C:\Program Files (x86)\cloudflared', 'C:\ProgramData\cloudflared')) {
        if (Test-Path -LiteralPath $path) { throw "Target already exists; use a clean VPS or preserve/review it first: $path" }
    }
    if ((Get-Service -Name mosquitto,Cloudflared -ErrorAction SilentlyContinue) -or (Get-ScheduledTask -TaskName TomatoBackend -ErrorAction SilentlyContinue)) {
        throw 'Existing application services/tasks found. Review the existing deployment before restoring.'
    }
} else {
    $target = Join-Path $PSScriptRoot 'local-backend'
    $runtime = Join-Path $PSScriptRoot 'local-python312'
    if (Test-Path -LiteralPath $target) { throw "Local target already exists: $target" }
}

if (-not $PythonExe) {
    $PythonExe = Join-Path $runtime 'python.exe'
    if (-not (Test-Path -LiteralPath $PythonExe)) {
        $installer = Join-Path $PSScriptRoot 'runtime\python-3.12.10-amd64.exe'
        $signature = Get-AuthenticodeSignature -LiteralPath $installer
        if ($signature.Status -ne 'Valid') { throw 'Python installer signature could not be verified.' }
        $allUsers = if ($Mode -eq 'VPS') { 1 } else { 0 }
        $installArgs = "/quiet InstallAllUsers=$allUsers TargetDir=`"$runtime`" Include_pip=1 Include_test=0 Include_doc=0 Include_launcher=0 AssociateFiles=0 Shortcuts=0 PrependPath=0"
        $process = Start-Process -FilePath $installer -ArgumentList $installArgs -WindowStyle Hidden -Wait -PassThru
        if ($process.ExitCode -notin @(0, 3010)) { throw "Python setup failed: $($process.ExitCode)" }
    }
}
Native-Checked $PythonExe @((Join-Path $PSScriptRoot 'verify_runtime.py'))

New-Item -ItemType Directory -Path $target | Out-Null
foreach ($item in Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'payload\backend') -Force) {
    if ($Mode -eq 'Local' -and $item.Name -eq '.env') { continue }
    Copy-Item -LiteralPath $item.FullName -Destination $target -Recurse
}
if ($Mode -eq 'Local') {
    $localSecret = ([guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'))
    @('MQTT_BROKER=', 'MQTT_USERNAME=', 'MQTT_PASSWORD=', 'CF_SYNC_ENABLED=false', 'DATABASE_URL=sqlite:///./tomato_mqtt.db', "JWT_SECRET=$localSecret") |
        Set-Content -LiteralPath (Join-Path $target '.env') -Encoding ASCII
}
Native-Checked $PythonExe @('-m', 'venv', (Join-Path $target '.venv'))
$venvPython = Join-Path $target '.venv\Scripts\python.exe'
Native-Checked $venvPython @('-m', 'pip', 'install', '--no-index', '--find-links', (Join-Path $PSScriptRoot 'wheelhouse'), '-r', (Join-Path $PSScriptRoot 'requirements-vps-lock.txt'))
Native-Checked $venvPython @('-m', 'pip', 'check')
Native-Checked $venvPython @((Join-Path $PSScriptRoot 'verify_database.py'), (Join-Path $target 'tomato_mqtt.db'))

if ($Mode -eq 'VPS') {
    $redist = Join-Path $PSScriptRoot 'runtime\vc_redist.x64.exe'
    if ((Get-AuthenticodeSignature -LiteralPath $redist).Status -ne 'Valid') { throw 'VC++ installer signature could not be verified.' }
    $process = Start-Process -FilePath $redist -ArgumentList '/install /quiet /norestart' -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode -notin @(0, 1638, 3010)) { throw "VC++ runtime setup failed: $($process.ExitCode)" }
    foreach ($relative in @('Program Files\mosquitto', 'Program Files (x86)\cloudflared')) {
        $dest = Join-Path 'C:\' $relative
        New-Item -ItemType Directory -Path $dest -Force | Out-Null
        foreach ($tree in @((Join-Path $PSScriptRoot 'binaries\C'), (Join-Path $PSScriptRoot 'payload\infra\C'))) {
            $source = Join-Path $tree $relative
            if (Test-Path -LiteralPath $source) {
                Get-ChildItem -LiteralPath $source -Force | Copy-Item -Destination $dest -Recurse -Force
            }
        }
    }
    New-Item -ItemType Directory -Path 'C:\ProgramData\cloudflared' | Out-Null
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'payload\infra\C\ProgramData\cloudflared\token') -Destination 'C:\ProgramData\cloudflared\token'
    Native-Checked 'icacls.exe' @('C:\backend\.env', '/inheritance:r', '/grant:r', '*S-1-5-18:F', '*S-1-5-32-544:F')
    Native-Checked 'icacls.exe' @('C:\ProgramData\cloudflared\token', '/inheritance:r', '/grant:r', '*S-1-5-18:F', '*S-1-5-32-544:F')
    [Environment]::SetEnvironmentVariable('MOSQUITTO_DIR', 'C:\Program Files\mosquitto', 'Machine')
    $env:MOSQUITTO_DIR = 'C:\Program Files\mosquitto'
    New-Service -Name mosquitto -DisplayName 'Mosquitto Broker' -BinaryPathName '"C:\Program Files\mosquitto\mosquitto.exe" run' -StartupType Manual | Out-Null
    New-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Services\mosquitto' -Name Environment -PropertyType MultiString -Value @('MOSQUITTO_DIR=C:\Program Files\mosquitto') | Out-Null
    New-Service -Name Cloudflared -DisplayName 'Cloudflared agent' -BinaryPathName '"C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel run --token-file C:\ProgramData\cloudflared\token' -StartupType Manual | Out-Null
    $action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument 'C:\backend\run-background.vbs' -WorkingDirectory 'C:\backend'
    $principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
    Register-ScheduledTask -TaskName TomatoBackend -Action $action -Trigger (New-ScheduledTaskTrigger -AtStartup) -Principal $principal -Settings $settings | Out-Null
    Disable-ScheduledTask -TaskName TomatoBackend | Out-Null
    Write-Host 'VPS environment restored. Review .env and Cloudflare routes, then run Enable-Services.ps1.'
} else {
    Write-Host 'Local environment ready. Run Start-Local.ps1, then open http://127.0.0.1:10001'
}
