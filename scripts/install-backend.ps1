$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "lib\python.ps1")

$Backend = Join-Path (Resolve-Path (Join-Path $PSScriptRoot "..")) "backend"
$python = Ensure-BackendVenv $Backend

Write-Host "Installing Python dependencies into venv..." -ForegroundColor Cyan
& $python -m pip install -r (Join-Path $Backend "requirements.txt")

Write-Host "Installing Playwright Chromium..." -ForegroundColor Cyan
& $python -m playwright install chromium

Write-Host "Backend install complete." -ForegroundColor Green
