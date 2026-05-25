$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "lib\python.ps1")

$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Backend = Join-Path $Root "backend"

Write-Host ""
Write-Host "  Installing Lead Generation Antigravity" -ForegroundColor Cyan
Write-Host "  ----------------------------------------" -ForegroundColor DarkGray
Write-Host ""

Write-Host "[1/5] Root npm packages..." -ForegroundColor Yellow
Set-Location $Root
npm install

Write-Host "[2/5] Client (React)..." -ForegroundColor Yellow
Set-Location (Join-Path $Root "client")
npm install

Write-Host "[3/5] Python virtual environment..." -ForegroundColor Yellow
$python = Ensure-BackendVenv $Backend

Write-Host "[4/5] Backend (Python packages)..." -ForegroundColor Yellow
& $python -m pip install -r (Join-Path $Backend "requirements.txt")

Write-Host "[5/5] Playwright Chromium..." -ForegroundColor Yellow
& $python -m playwright install chromium

Write-Host ""
Write-Host "  Done. Next steps:" -ForegroundColor Green
Write-Host "    1. Copy backend\.env.example to backend\.env and set DATABASE_URL"
Write-Host "    2. Run:  npm run dev   or   .\scripts\start-dev.ps1"
Write-Host ""
Write-Host "  Activate venv (optional):" -ForegroundColor DarkGray
Write-Host "    .\backend\venv\Scripts\Activate.ps1"
Write-Host ""
