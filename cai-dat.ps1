# Cài Youtube Create: phần mềm cần có, thư viện, bản build, app Windows và lối tắt ngoài Desktop.
# Chạy lại lúc nào cũng được: phần đã có thì bỏ qua.
param([switch]$KhongMo) # Chỉ cài, không tạo lối tắt và không mở app.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$goc = $PSScriptRoot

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
    if (& $ready) { Write-Host "   $label`: đã có"; return }
    if (-not (Test-Tool 'winget')) { throw "Máy chưa có winget. Cài 'App Installer' trong Microsoft Store rồi chạy lại." }
    Write-Host "   $label`: đang cài..."
    & winget install --exact --id $id --accept-package-agreements --accept-source-agreements
    Update-Path
    if (-not (& $ready)) { throw "Chưa cài được $label. Khởi động lại máy rồi chạy lại file này, hoặc tự cài $label." }
}
function Invoke-Bun($label) {
    & bun @args
    if ($LASTEXITCODE -ne 0) { throw "$label bị lỗi. Xem dòng báo lỗi ở trên, rồi chạy lại file này." }
}

try {
    Write-Host 'YOUTUBE CREATE: CÀI ĐẶT' -ForegroundColor White
    Update-Path
    Write-Step '1/4 Phần mềm cần có'
    Install-Tool 'OpenJS.NodeJS.LTS' 'Node.js' { Test-Node }
    Install-Tool 'Oven-sh.Bun' 'Bun' { Test-Tool 'bun' }
    Install-Tool 'Gyan.FFmpeg' 'FFmpeg' { Test-Tool 'ffmpeg' }
    Install-Tool 'Google.Chrome' 'Google Chrome' { Test-Chrome }

    Push-Location (Join-Path $goc 'hyperframes')
    try {
        Write-Step '2/4 Tải thư viện'
        Invoke-Bun 'Tải thư viện' install
        Write-Step '3/4 Build app (mất vài phút)'
        Invoke-Bun 'Build' run build
    } finally { Pop-Location }

    Write-Step '4/4 Tạo app Windows'
    $app = Join-Path $goc 'Youtube Create.exe'
    & cmd /c "`"$goc\hyperframes\app-windows\dong-goi.bat`""
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $app)) { throw 'Chưa tạo được Youtube Create.exe. Nếu app đang mở, tắt hẳn ở khay đồng hồ rồi chạy lại.' }

    if (-not $KhongMo) {
        $link = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Youtube Create.lnk'))
        $link.TargetPath = $app
        $link.WorkingDirectory = $goc
        $link.Save()
        Start-Process $app
    }
    Write-Host "`nXONG. App nằm ở: $app" -ForegroundColor Green
    Write-Host 'Đừng chuyển hoặc xóa thư mục này. Tiếp theo: đăng nhập một AI (Claude, Codex hoặc Gemini), xem README.md.'
} catch {
    Write-Host "`nCHƯA XONG: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
