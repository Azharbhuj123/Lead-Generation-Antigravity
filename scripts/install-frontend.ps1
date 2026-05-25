$ErrorActionPreference = "Stop"
$Client = Join-Path (Resolve-Path (Join-Path $PSScriptRoot "..")) "client"

Set-Location $Client
Write-Host "Installing client dependencies..." -ForegroundColor Cyan
npm install
Write-Host "Frontend install complete." -ForegroundColor Green
