param([switch]$TestPackage, [switch]$Offline)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$version = (Select-String -LiteralPath Cargo.toml -Pattern '^version = "([^"]+)"' | Select-Object -First 1).Matches[0].Groups[1].Value
$work = Join-Path $PWD 'target/setup'
$wix = Join-Path $PWD 'target/wix/wix.exe'
if (!(Test-Path -LiteralPath $wix)) {
    if ($Offline) {throw 'Build online once to cache WiX 4.0.6'}
    dotnet tool install wix --tool-path target/wix --version 4.0.6 --allow-roll-forward
    if ($LASTEXITCODE) {throw 'WiX unavailable'}
}
New-Item -ItemType Directory -Force $work | Out-Null
node installer/icon.cjs "$work/Webify.ico"
if ($LASTEXITCODE) {throw 'Icon generation failed'}
$source = Join-Path $work "Webify-$version"
Expand-Archive -LiteralPath 'dist/Webify-Windows-x64.zip' -DestinationPath $work -Force
$brand = if ($TestPackage) {'WebifySetupTest'} else {'Webify'}
function Get-SetupGuid([string]$id) {
    $stream = [Text.Encoding]::UTF8.GetBytes("SanLARAN/$brand/$id")
    [byte[]]$data = ([Security.Cryptography.SHA256]::Create().ComputeHash($stream))[0..15]
    $data[7] = ($data[7] -band 15) -bor 64
    $data[8] = ($data[8] -band 63) -bor 128
    return ([guid]::new($data)).ToString('B')
}
$code = Get-SetupGuid "Product/$version"
$defines = @('-d',"Product=$brand",'-d',"Version=$version",'-d',"Code=$code",'-d',"Icon=$work\Webify.ico",'-d',"Source=$source")
foreach ($id in 'Upgrade','Files','Menu','Desktop') {
    $defines += @('-d',"$id=$(Get-SetupGuid $id)")
}
& $wix build -arch x64 installer/Product.wxs @defines -out "$work/$brand.msi"
if ($LASTEXITCODE) {throw 'MSI build failed'}
Set-Content "$work/$brand.code" $code -Encoding Ascii
