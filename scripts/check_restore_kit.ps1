param([string]$Kit)
$ErrorActionPreference = 'Stop'
foreach ($file in Get-ChildItem -LiteralPath $Kit -Filter '*.ps1') {
    $tokens = $null
    $parseErrors = $null
    [Management.Automation.Language.Parser]::ParseFile($file.FullName, [ref]$tokens, [ref]$parseErrors) | Out-Null
    if ($parseErrors.Count -gt 0) { throw ($parseErrors | Out-String) }
    Write-Host "PowerShell syntax OK: $($file.Name)"
}
foreach ($file in Get-ChildItem -LiteralPath (Join-Path $Kit 'runtime') -Filter '*.exe') {
    $signature = Get-AuthenticodeSignature -LiteralPath $file.FullName
    Write-Host "$($file.Name): signature=$($signature.Status)"
    if ($signature.Status -ne 'Valid') { throw 'Invalid installer signature' }
}
