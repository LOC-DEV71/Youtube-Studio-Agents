# Puts an update that was already downloaded in place. The Windows app runs this before it starts.
# When something fails, the version from before is put back, and it is not tried again by itself.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$Host.UI.RawUI.WindowTitle = 'Youtube Create'
$root = $PSScriptRoot
$work = Join-Path $root 'cap-nhat'
$planFile = Join-Path $work 'ke-hoach.json'
if (-not (Test-Path -LiteralPath $planFile)) { exit 0 }
$new = Join-Path $work 'moi'
$old = Join-Path $work 'cu'
$app = Join-Path $root 'Youtube Create.exe'
$oldApp = Join-Path $root 'Youtube Create.cu.exe'
$env:Path = "$env:USERPROFILE\.bun\bin;$env:Path"

function Copy-Into($from, $to) {
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($to))
    [IO.File]::Copy($from, $to, $true)
}
function Invoke-Bun {
    Push-Location (Join-Path $root 'hyperframes')
    try { & bun @args; if ($LASTEXITCODE -ne 0) { throw "bun $args failed" } } finally { Pop-Location }
}
function Write-Text($file, $text) { [IO.File]::WriteAllText($file, $text, (New-Object Text.UTF8Encoding $false)) }

$plan = [IO.File]::ReadAllText($planFile) | ConvertFrom-Json
$files = @($plan.files | Where-Object { $_ })
$gone = @($plan.remove | Where-Object { $_ })
$started = $false
try {
    Write-Host 'Dang cap nhat Youtube Create, cho mot chut... / Updating Youtube Create, please wait...' -ForegroundColor Cyan
    foreach ($name in $files) { if (-not [IO.File]::Exists((Join-Path $new $name))) { throw "$name is missing" } }
    if ([IO.Directory]::Exists($old)) { [IO.Directory]::Delete($old, $true) }
    foreach ($name in $files + $gone) {
        $now = Join-Path $root $name
        if ([IO.File]::Exists($now)) { Copy-Into $now (Join-Path $old $name) }
    }
    $started = $true
    foreach ($name in $files) { Copy-Into (Join-Path $new $name) (Join-Path $root $name) }
    foreach ($name in $gone) { [IO.File]::Delete((Join-Path $root $name)) }
    if ($plan.install) { Invoke-Bun install }
    if ($plan.build) { Invoke-Bun run build }
    if ($plan.app -and [IO.File]::Exists($app)) {
        # A running program cannot be written over, but it can be moved aside.
        if ([IO.File]::Exists($oldApp)) { [IO.File]::Delete($oldApp) }
        [IO.File]::Move($app, $oldApp)
        & cmd /c "`"$root\hyperframes\app-windows\dong-goi.bat`""
        if ($LASTEXITCODE -ne 0 -or -not [IO.File]::Exists($app)) {
            if ([IO.File]::Exists($app)) { [IO.File]::Delete($app) }
            [IO.File]::Move($oldApp, $app)
            throw 'Youtube Create.exe could not be built'
        }
    }
    Write-Text (Join-Path $root 'phien-ban.txt') "$($plan.to) $($plan.date)`n"
    $failure = Join-Path $work 'loi.json'
    if ([IO.File]::Exists($failure)) { [IO.File]::Delete($failure) }
} catch {
    $why = $_.Exception.Message
    Write-Host "Chua cap nhat duoc, dung lai ban cu. / Not updated, going back. ($why)" -ForegroundColor Yellow
    if ($started) {
        foreach ($name in $files + $gone) {
            $before = Join-Path $old $name
            $now = Join-Path $root $name
            if ([IO.File]::Exists($before)) { Copy-Into $before $now } elseif ([IO.File]::Exists($now)) { [IO.File]::Delete($now) }
        }
        try {
            if ($plan.install) { Invoke-Bun install }
            if ($plan.build) { Invoke-Bun run build }
        } catch { Write-Host $_.Exception.Message -ForegroundColor Yellow }
    }
    Write-Text (Join-Path $work 'loi.json') (@{ to = $plan.to; message = "Bản mới chưa cài được nên app giữ bản cũ. ($why)" } | ConvertTo-Json)
} finally {
    [IO.File]::Delete($planFile)
    if ([IO.Directory]::Exists($new)) { [IO.Directory]::Delete($new, $true) }
}
exit 0
