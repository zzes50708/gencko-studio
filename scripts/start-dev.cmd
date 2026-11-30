@echo off
REM Keep this window open so startup errors and the actual Local URL stay visible.
cd /d "%~dp0.."

echo Starting local preview. Wait for the Nitro server build to finish.
call npm.cmd run dev
if errorlevel 1 pause
