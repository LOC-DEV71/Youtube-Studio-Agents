# Installs Youtube Create: required software, libraries, build, Windows app and a Desktop shortcut.
# Safe to run again: what is already there is skipped.
param([switch]$NoLaunch) # Only install: no shortcut, and the app is not opened.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$appRoot = $PSScriptRoot

function Write-Step($text) { Write-Host "`n>> $text" -ForegroundColor Cyan }
function Update-Path {
    $env:Path = @([Environment]::GetEnvironmentVariable('Path', 'Machine'), [Environment]::GetEnvironmentVariable('Path', 'User'), "$env:USERPROFILE\.bun\bin", $env:Path) -join ';'
}
function Test-Tool($name) { [bool](Get-Command $name -CommandType Application -ErrorAction SilentlyContinue) }
function Test-Node {
    if (-not (Test-Tool 'node')) { return $false }
    return [version]((& node -v).TrimStart('v')) -ge [version]'22.19.0'
}
function Test-Chrome {
    foreach ($root in 'HKLM:', 'HKCU:') {
        if (Test-Path "$root\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe") { return $true }
    }
    return $false
}
function Install-Tool($id, $label, [scriptblock]$ready) {
    if (& $ready) { Write-Host "   $label`: already installed"; return }
    if (-not (Test-Tool 'winget')) { throw "winget is missing. Install 'App Installer' from the Microsoft Store, then run this again." }
    Write-Host "   $label`: installing..."
    & winget install --exact --id $id --accept-package-agreements --accept-source-agreements
    Update-Path
    if (-not (& $ready)) { throw "$label could not be installed. Restart your PC and run this again, or install $label yourself." }
}
function Invoke-Bun($label) {
    & bun @args
    if ($LASTEXITCODE -ne 0) { throw "$label failed. Read the error above, then run this again." }
}

try {
    Write-Host 'YOUTUBE CREATE SETUP' -ForegroundColor White
    Update-Path
    Write-Step '1/4 Required software'
    Install-Tool 'OpenJS.NodeJS.LTS' 'Node.js' { Test-Node }
    Install-Tool 'Oven-sh.Bun' 'Bun' { Test-Tool 'bun' }
    Install-Tool 'Gyan.FFmpeg' 'FFmpeg' { Test-Tool 'ffmpeg' }
    Install-Tool 'Google.Chrome' 'Google Chrome' { Test-Chrome }

    Push-Location (Join-Path $appRoot 'hyperframes')
    try {
        Write-Step '2/4 Downloading libraries'
        Invoke-Bun 'Downloading libraries' install
        Write-Step '3/4 Building the app (a few minutes)'
        Invoke-Bun 'Build' run build
    } finally { Pop-Location }

    Write-Step '4/4 Creating the Windows app'
    $app = Join-Path $appRoot 'Youtube Create.exe'
    & cmd /c "`"$appRoot\hyperframes\app-windows\dong-goi.bat`""
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $app)) { throw 'Youtube Create.exe could not be created. If the app is open, quit it from the system tray and run this again.' }

    if (-not $NoLaunch) {
        $link = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Youtube Create.lnk'))
        $link.TargetPath = $app
        $link.WorkingDirectory = $appRoot
        $link.Save()
        Start-Process $app
    }
    Write-Host "`nDONE. The app is here: $app" -ForegroundColor Green
    Write-Host 'Keep this folder where it is. Next, sign in to an AI (Claude, Codex or Gemini): see README.md.'
} catch {
    Write-Host "`nNOT FINISHED: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
