@echo off
cd /d "%~dp0"
set EVAL=1
call npm install
if errorlevel 1 goto end
start "" cmd /c "timeout /t 5 >nul & start http://localhost:3000"
call npm start
:end
pause
