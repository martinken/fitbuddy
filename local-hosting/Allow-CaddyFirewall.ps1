#Requires -RunAsAdministrator
$ErrorActionPreference = 'Stop'

$caddyPath = (Resolve-Path (Join-Path $PSScriptRoot 'caddy.exe')).Path
$ruleName = 'FitBuddy Local Caddy HTTPS'

Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule `
    -DisplayName $ruleName `
    -Direction Inbound `
    -Program $caddyPath `
    -Protocol TCP `
    -LocalPort 443,5183,5184,5193,5194,5203,5204,5213,5214 `
    -Action Allow `
    -Profile Private `
    -Description 'Allows local-network HTTPS access to FitBuddy, FitProf, Khord, and Akshun.' | Out-Null

Write-Host "Firewall rule created: $ruleName"
