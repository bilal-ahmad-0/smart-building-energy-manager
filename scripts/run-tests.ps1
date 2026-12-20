# Backend (pytest) and frontend (vitest) tests
.\.venv\Scripts\python.exe -m pytest
Push-Location frontend
npm test
Pop-Location
