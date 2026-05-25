$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "lib\python.ps1")

$Backend = Join-Path (Resolve-Path (Join-Path $PSScriptRoot "..")) "backend"
$python = Ensure-BackendVenv $Backend

Write-Host ""
Write-Host "  Virtual environment ready: backend\venv" -ForegroundColor Green
Write-Host ""
Write-Host "  Activate (PowerShell):" -ForegroundColor Cyan
Write-Host "    .\backend\venv\Scripts\Activate.ps1"
Write-Host ""
Write-Host "  Then install packages:" -ForegroundColor Cyan
Write-Host "    .\scripts\install-backend.ps1"
Write-Host "    # or:  npm run install:backend"
Write-Host ""
