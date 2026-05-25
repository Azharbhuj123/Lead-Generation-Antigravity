$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "lib\python.ps1")

$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$Backend = Join-Path $Root "backend"
$python = Get-BackendPython $Backend

if ($python -eq "python") {
    Write-Host "Tip: Run npm run setup to create backend\venv" -ForegroundColor Yellow
}

Set-Location $Backend

Write-Host "Starting API server on http://localhost:8000" -ForegroundColor Cyan
& $python -m uvicorn src.api.app:app --reload --host 0.0.0.0 --port 8000
