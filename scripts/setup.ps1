# One-time setup (Windows PowerShell). Run from the project root:  .\scripts\setup.ps1
$ErrorActionPreference = "Stop"
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Push-Location frontend
npm install
Pop-Location
Write-Host "Setup complete. Start the backend:  .\scripts\run-backend.ps1   and the frontend:  .\scripts\run-frontend.ps1"
