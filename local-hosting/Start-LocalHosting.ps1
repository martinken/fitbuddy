$ErrorActionPreference = 'Stop'

$hostingRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$caddy = Join-Path $hostingRoot 'caddy.exe'
$config = Join-Path $hostingRoot 'Caddyfile'
$env:CADDY_HOME = Join-Path $hostingRoot 'data'

New-Item -ItemType Directory -Force -Path $env:CADDY_HOME | Out-Null

if (-not (Test-Path -LiteralPath $caddy)) {
    throw "Caddy was not found: $caddy"
}

if (-not (Test-Path -LiteralPath $config)) {
    throw "Caddyfile was not found: $config"
}

$adminAvailable = $false
try {
    $response = Invoke-WebRequest -Uri 'http://127.0.0.1:2019/config/' -UseBasicParsing -TimeoutSec 2
    $adminAvailable = $response.StatusCode -eq 200
}
catch {
    # No running Caddy admin endpoint; start the server below.
}
if ($adminAvailable) {
    & $caddy reload --config $config --adapter caddyfile
    if ($LASTEXITCODE -ne 0) {
        throw 'Caddy configuration reload failed.'
    }
    Write-Host 'Reloaded running Caddy.'
    exit 0
}

& $caddy validate --config $config --adapter caddyfile
if ($LASTEXITCODE -ne 0) {
    throw 'Caddy configuration validation failed.'
}

Write-Host 'Serving FitBuddy on HTTPS port 5193.'
Write-Host 'Serving FitProf on HTTPS port 5183.'
Write-Host 'Serving Khord on HTTPS port 5203.'
Write-Host 'Serving Akshun on HTTPS port 5213.'
& $caddy run --config $config --adapter caddyfile
if ($LASTEXITCODE -ne 0) {
    throw "Caddy exited with code $LASTEXITCODE."
}
