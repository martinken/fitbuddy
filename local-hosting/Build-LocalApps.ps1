$ErrorActionPreference = 'Stop'

$projects = @(
    'C:\Users\168km\Documents\web\fitbuddy',
    'C:\Users\168km\Documents\web\fitprof',
    'C:\Users\168km\Documents\web\khord',
    'C:\Users\168km\Documents\web\akshun'
)

foreach ($project in $projects) {
    if (-not (Test-Path -LiteralPath (Join-Path $project 'package.json'))) {
        throw "package.json was not found: $project"
    }

    Push-Location $project
    try {
        Write-Host "Building $project"
        npm run build
        if ($LASTEXITCODE -ne 0) {
            throw "Build failed: $project"
        }

        $dist = Join-Path $project 'dist'
        foreach ($requiredFile in @('sw.js', 'dev-sw.js', 'manifest.webmanifest', 'version.json')) {
            $requiredPath = Join-Path $dist $requiredFile
            if (-not (Test-Path -LiteralPath $requiredPath -PathType Leaf)) {
                throw "Build is missing required PWA artifact: $requiredPath"
            }
        }

        $package = Get-Content -LiteralPath (Join-Path $project 'package.json') -Raw | ConvertFrom-Json
        $metadata = Get-Content -LiteralPath (Join-Path $dist 'version.json') -Raw | ConvertFrom-Json
        if ($metadata.schemaVersion -ne 1 -or $metadata.version -ne $package.version -or [string]::IsNullOrWhiteSpace($metadata.buildId)) {
            throw "Invalid update metadata for $project"
        }
        Write-Host "Verified update metadata $($metadata.version) ($($metadata.buildId))"
    }
    finally {
        Pop-Location
    }
}

Write-Host 'All local PWA builds completed.'
