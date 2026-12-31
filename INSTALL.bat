@echo off
rem Double-click to install Youtube Create. Every step is in install.ps1.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
pause
