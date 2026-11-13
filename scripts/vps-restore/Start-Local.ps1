param([int]$Port = 10001)
$ErrorActionPreference = 'Stop'
$target = Join-Path $PSScriptRoot 'local-backend'
$python = Join-Path $target '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $python)) { throw 'Run Install-Environment.ps1 -Mode Local first.' }
Push-Location $target
try {
    & $python (Join-Path $PSScriptRoot 'run_local.py') $target $Port
    if ($LASTEXITCODE -ne 0) { throw "Local backend exited: $LASTEXITCODE" }
} finally { Pop-Location }
