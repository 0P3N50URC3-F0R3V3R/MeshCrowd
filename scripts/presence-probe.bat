@echo off
cd /d "%~dp0.."
if exist "runtime\node.exe" (
  "runtime\node.exe" scripts\presence-probe.js
) else (
  node scripts\presence-probe.js
)
pause
