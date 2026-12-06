@echo off
setlocal
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 "%~dp0scripts\launch.py" %*
) else (
  python "%~dp0scripts\launch.py" %*
)
if errorlevel 1 (
  echo Launcher failed. Install Python 3.10 or later from https://www.python.org/downloads/ and enable PATH.
  pause
)
