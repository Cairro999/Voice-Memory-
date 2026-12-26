@echo off
cd /d "%~dp0"
if exist ".env" for /f "usebackq eol=# tokens=1,* delims==" %%A in (".env") do set "%%A=%%B"
if not exist ".venv\Scripts\python.exe" (
  echo Python environment not found. Create it with: py -m venv .venv
  exit /b 1
)
".venv\Scripts\python.exe" -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
