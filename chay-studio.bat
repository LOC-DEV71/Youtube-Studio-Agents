@echo off
chcp 65001 >nul
rem Mo Studio tieng Viet, chay hoan toan tren may nay.
rem Dung: bam dup de mo app (chua mo phim nao), hoac keo tha mot thu muc phim vao file nay.
setlocal
cd /d "%~dp0"
set "PATH=%USERPROFILE%\.bun\bin;%PATH%"
set "VITE_HYPERFRAMES_LANG=vi"
set "VITE_HYPERFRAMES_LOCAL_ONLY=1"
set "VITE_HYPERFRAMES_NO_TELEMETRY=1"
set "HYPERFRAMES_NO_TELEMETRY=1"
set "DO_NOT_TRACK=1"
set "HYPERFRAMES_NO_UPDATE_CHECK=1"
set "HYPERFRAMES_SKIP_UPDATE_CHECK=1"
set "HYPERFRAMES_NO_AUTO_INSTALL=1"
set "HYPERFRAMES_NO_FEEDBACK=1"
set "HYPERFRAMES_SKIP_SKILLS=1"
rem Giong doc Kokoro chay tren may, cai trong thu muc giong-doc.
set "HYPERFRAMES_PYTHON=%~dp0giong-doc\Scripts\python.exe"
set "PHIM=%~1"
rem Studio can mot thu muc de khoi dong: dung mot trang trang, khong nam trong danh sach phim.
set "TRONG=%~dp0hyperframes\packages\studio\data\khoi-dong"
if not exist "%TRONG%\index.html" (
  mkdir "%TRONG%" 2>nul
  copy /y "%~dp0hyperframes\packages\cli\src\templates\blank\index.html" "%TRONG%\" >nul
)
if "%PHIM%"=="" set "PHIM=%TRONG%"
echo Dang mo Studio...
echo Giu cua so nay mo. Dong cua so la tat Studio.
set "TEN="
if not "%~1"=="" for %%I in ("%PHIM%") do set "TEN=%%~nxI"
rem Doi Studio san sang roi mo thanh cua so rieng (Chrome, khong co thi Edge).
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "$u='http://127.0.0.1:5190/'; for($i=0;$i -lt 60;$i++){try{$null=Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 $u;break}catch{Start-Sleep 1}}; $a='--app='+$u; if($env:TEN){$a+='#project/'+[uri]::EscapeDataString($env:TEN)}; try{Start-Process chrome $a -ErrorAction Stop}catch{Start-Process msedge $a}"
node hyperframes\node_modules\tsx\dist\cli.mjs hyperframes\packages\cli\src\cli.ts preview "%PHIM%" --foreground --no-open --port 5190
pause
