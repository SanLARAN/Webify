param([switch]$Offline, [switch]$Test)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$bundle = 'tools/scene/node_modules/.bin/esbuild.cmd'
if (!(Test-Path -LiteralPath $bundle)) {
    if ($Offline) {throw 'Cache the scene dependencies with npm ci --prefix tools/scene'}
    npm.cmd ci --prefix tools/scene
    if ($LASTEXITCODE) {throw 'Scene dependencies unavailable'}
}
& ./installer/payload.ps1 -Offline:$Offline
& $bundle tools/scene/setup.js --bundle --minify --loader:.bin=binary --loader:.png=dataurl --outfile=target/setup/yste.js
if ($LASTEXITCODE) {throw 'Scene build failed'}
$oldFlags=$env:RUSTFLAGS
$oldTarget=$env:CARGO_TARGET_DIR
$oldRc=$env:WEBIFY_RC
try {
    $env:WEBIFY_RC = (Get-Item 'C:/Program Files (x86)/Windows Kits/10/bin/*/x64/rc.exe' | Sort-Object FullName -Descending | Select-Object -First 1).FullName
    if (!$env:WEBIFY_RC) {throw 'Windows SDK resource compiler is required'}
    $env:RUSTFLAGS = '-C target-feature=+crt-static'
    $env:CARGO_TARGET_DIR = Join-Path $PWD 'target/setup-rust'
    $flags = @('--locked','--release','--manifest-path','installer/Cargo.toml')
    if ($Offline) {$flags += '--offline'}
    if ($Test) {
        cargo +stable-x86_64-pc-windows-msvc test @flags
        if ($LASTEXITCODE) {throw 'Setup tests failed'}
        node tools/scene/setup.test.cjs
        if ($LASTEXITCODE) {throw 'Setup UI tests failed'}
    }
    cargo +stable-x86_64-pc-windows-msvc build @flags
    if ($LASTEXITCODE) {throw 'Setup build failed'}
    Copy-Item -LiteralPath target/setup-rust/release/webify-setup.exe -Destination dist/Webify-Setup.exe -Force
    Get-FileHash -LiteralPath dist/Webify-Setup.exe
} finally {
    $env:RUSTFLAGS=$oldFlags
    $env:CARGO_TARGET_DIR=$oldTarget
    $env:WEBIFY_RC=$oldRc
}
