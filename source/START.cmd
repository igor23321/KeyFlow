@echo off
setlocal
cd /d "%~dp0"
where py.exe >nul 2>nul && py -3 -c "import sys; sys.exit(sys.version_info < (3,8))" >nul 2>nul && goto usepy
where node.exe >nul 2>nul && goto usenode
where python.exe >nul 2>nul && python -c "import sys; sys.exit(sys.version_info < (3,8))" >nul 2>nul && goto usepython
echo Install Python 3 or Node.js to start KeyFlow locally.
pause
exit /b 1
:usepy
py -3 start.py
goto done
:usenode
node start.mjs
goto done
:usepython
python start.py
:done
if errorlevel 1 pause
