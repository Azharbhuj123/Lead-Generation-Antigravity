$ErrorActionPreference = "Stop"
$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$Client = Join-Path $Root "client"

Set-Location $Client

if (-not (Test-Path "node_modules")) {
    Write-Host "Installing client dependencies..." -ForegroundColor Yellow
    npm install
}

Write-Host "Starting React app (Vite)..." -ForegroundColor Cyan
npm run dev
