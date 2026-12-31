@echo off
rem Bam dup de cai Youtube Create. Moi buoc nam trong cai-dat.ps1.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0cai-dat.ps1" %*
pause
