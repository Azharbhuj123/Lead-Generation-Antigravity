# Run backend + frontend (opens two terminal windows)
$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Scripts = Join-Path $Root "scripts"

Write-Host ""
Write-Host "  Lead Generation Antigravity - Dev" -ForegroundColor Cyan
Write-Host "  --------------------------------" -ForegroundColor DarkGray
Write-Host ""

$portInUse = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue
if ($portInUse) {
    Write-Host "  Note: Port 8000 is already in use. Backend window may fail to start." -ForegroundColor Yellow
    Write-Host "        Stop the existing process or use scripts/start-frontend.ps1 only." -ForegroundColor Yellow
    Write-Host ""
}

Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-ExecutionPolicy", "Bypass",
    "-File", (Join-Path $Scripts "start-backend.ps1")
)

Start-Sleep -Seconds 2

Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-ExecutionPolicy", "Bypass",
    "-File", (Join-Path $Scripts "start-frontend.ps1")
)

Write-Host "  Backend:  http://localhost:8000" -ForegroundColor Green
Write-Host "  Frontend: http://localhost:5173" -ForegroundColor Green
Write-Host ""
Write-Host "  Close both terminal windows to stop." -ForegroundColor DarkGray
Write-Host ""
