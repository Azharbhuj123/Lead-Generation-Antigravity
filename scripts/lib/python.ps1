function Get-BackendPython {
    param([string]$BackendDir)
    $venvPython = Join-Path $BackendDir "venv\Scripts\python.exe"
    if (Test-Path $venvPython) {
        return $venvPython
    }
    return "python"
}

function Ensure-BackendVenv {
    param([string]$BackendDir)
    $venvPython = Join-Path $BackendDir "venv\Scripts\python.exe"
    if (Test-Path $venvPython) {
        Write-Host "  Virtual env already exists: backend\venv" -ForegroundColor DarkGray
        return $venvPython
    }
    Write-Host "  Creating virtual environment: backend\venv" -ForegroundColor Yellow
    Push-Location $BackendDir
    try {
        python -m venv venv
        if (-not (Test-Path "venv\Scripts\python.exe")) {
            throw "venv creation failed. Is Python installed?"
        }
    }
    finally {
        Pop-Location
    }
    return $venvPython
}
