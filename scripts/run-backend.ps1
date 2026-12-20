# Terminal 1 (project root):  .\scripts\run-backend.ps1
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
