@echo off
setlocal
cd /d "%~dp0"

set "PY=python"
python -c "import sys" >nul 2>nul || set "PY=py -3"
%PY% -c "import sys" >nul 2>nul
if errorlevel 1 (
  echo Python 3 was not found or is not working.
  echo Install Python 3 from https://www.python.org/downloads/ and run start.bat again.
  pause
  exit /b 1
)

%PY% serve.py
if errorlevel 1 pause
endlocal
