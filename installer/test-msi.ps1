# Run after payload.ps1 -TestPackage. This MSI has its own identity and registry subtree.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$base = Join-Path $PWD 'target/setup'
$msi = Join-Path $base 'WebifySetupTest.msi'
$code = (Get-Content (Join-Path $base 'WebifySetupTest.code') -Raw).Trim()
if ($code -notmatch '^\{[a-fA-F0-9-]{36}\}$') { throw 'Unexpected test code' }
$key = 'HKCU:\Software\SanLARAN\WebifySetupTest'
$path = Join-Path $base ('Test install ' + [guid]::NewGuid().ToString())
$desktop = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'WebifySetupTest.lnk'
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'WebifySetupTest.lnk'
foreach ($name in $desktop,$menu,$key,$path) {
    if (Test-Path -LiteralPath $name) {throw "Test fixture exists $name"}
}
function Invoke-TestMsi([string]$Options) {
    $process = Start-Process -FilePath "$env:SystemRoot\System32\msiexec.exe" -WindowStyle Hidden -Wait -PassThru -ArgumentList "$Options /qn /norestart"
    if ($process.ExitCode) { throw "Windows Installer $($process.ExitCode)" }
}
try {
    Invoke-TestMsi "/i ""$msi"" INSTALLFOLDER=""$path"" /l*v ""$base\test-install.log"""
    if ((Get-ItemPropertyValue -Path $key -Name Path).TrimEnd('\') -ne $path) {throw 'Wrong destination'}
    $shell = New-Object -ComObject WScript.Shell
    foreach ($link in $desktop,$menu) {
        if ($shell.CreateShortcut($link).TargetPath -ne "$path\Webify.exe") {throw "Wrong shortcut $link"}
    }
    $version = Get-ItemPropertyValue -Path $key -Name Version
    foreach ($name in 'Webify.exe','WebView2Loader.dll','xray.exe','README.md','Three-LICENSE.txt','Xray-LICENSE.txt') {
        if ((Get-FileHash -LiteralPath "$base\Webify-$version\$name").Hash -ne (Get-FileHash -LiteralPath "$path\$name").Hash) {throw 'File mismatch'}
    }
    Set-Content -LiteralPath "$path\unrelated.txt" -Value 'Preserve'
    Write-Output 'Installed files, current user registry and both shortcuts verified'
} finally {
    if (Test-Path -LiteralPath $key) {
        Invoke-TestMsi "/x $code /l*v ""$base\test-remove.log"""
    }
}
foreach ($item in $desktop,$menu,$key,"$path\Webify.exe") {
    if (Test-Path -LiteralPath $item) {throw "Uninstall left $item"}
}
if ((Get-Content -LiteralPath "$path\unrelated.txt") -ne 'Preserve') {throw 'Unrelated file missing'}
Remove-Item -LiteralPath "$path\unrelated.txt"
[IO.Directory]::Delete($path,$false)
Write-Output 'Removal verified, unrelated files preserved'
