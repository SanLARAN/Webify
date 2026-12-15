param([switch]$Offline,[switch]$Test)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$ProgressPreference = 'SilentlyContinue'
$version = "v26.11.9"
$hash = "1262522266337b824f07beb8e1375786b437683b3890105469088f8e17e0a69d"
$archive = 'runtime/core.zip'
$release = 'dist/Webify-0.9'
New-Item -ItemType Directory -Force runtime, $release | Out-Null
if (!(Test-Path -LiteralPath $archive)) {
    if ($Offline) { throw "Missing $archive" }
    Invoke-WebRequest "https://github.com/XTLS/Xray-core/releases/download/$version/Xray-windows-64.zip" -UseBasicParsing -OutFile $archive
}
if ((Get-FileHash $archive).Hash -ne $hash) { throw 'Xray checksum mismatch' }
Expand-Archive -LiteralPath $archive -DestinationPath runtime/xray -Force
$flags = @('--locked')
if ($Offline) { $flags += '--offline' }
if ($Test) {
    New-Item -ItemType Directory -Force target/debug/deps | Out-Null
    Copy-Item runtime/xray/xray.exe target/debug/deps/
    cargo test --workspace @flags -- --include-ignored
    if ($LASTEXITCODE) {throw 'Rust tests failed'}
    node --test tools/access.test.cjs tools/routing.test.cjs integration/justify/link.test.cjs
    if ($LASTEXITCODE) {throw 'UI tests failed'}
}
cargo build --release @flags
if ($LASTEXITCODE) {throw 'Build failed'}
$loader = Get-ChildItem 'target/release/build/webview2-com-sys-*/out/x64/WebView2Loader.dll' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (!$loader) {throw 'Missing x64 loader'}
Copy-Item -LiteralPath $loader.FullName -Destination $release
Copy-Item -LiteralPath target/release/webify.exe -Destination "$release/Webify.exe"
Copy-Item -LiteralPath runtime/xray/xray.exe -Destination $release
Copy-Item -LiteralPath runtime/xray/LICENSE -Destination "$release/Xray-LICENSE.txt"
Copy-Item -LiteralPath ui/Three-LICENSE.txt -Destination $release
Copy-Item -LiteralPath README.md -Destination $release
Compress-Archive -LiteralPath $release -DestinationPath dist/Webify-Windows-x64.zip -Force
Get-FileHash dist/Webify-Windows-x64.zip


