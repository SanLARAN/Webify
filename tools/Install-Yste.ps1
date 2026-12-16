# Windows x64. No administrator access needed. Optional, per-user Yste installation.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Join-Path $env:LOCALAPPDATA 'Webify\Yste'
New-Item -ItemType Directory -Force -Path $root | Out-Null
function Install-LocalFile([string]$Label, [string]$Name, [string]$Url, [string]$Digest) {
    $out = Join-Path $root $Name
    Write-Host "Checking $Label..."
    if (Test-Path -LiteralPath $out) {
        if ((Get-FileHash -LiteralPath $out -Algorithm SHA256).Hash -ne $Digest) {
            throw "$Label checksum mismatch. Move the old file out of $root and retry."
        }
        return
    }
    $part = "$out.partial"
    if (!(Test-Path -LiteralPath $part) -or (Get-FileHash -LiteralPath $part).Hash -ne $Digest) {
        Write-Host "Downloading $Label..."
        curl.exe --proto '=https' --proto-redir '=https' -fL --retry 4 --connect-timeout 25 -C - -o $part $Url
        if ($LASTEXITCODE) { throw "Download failed. Run again to resume $Label." }
        if ((Get-FileHash -LiteralPath $part -Algorithm SHA256).Hash -ne $Digest) {
            throw "Checksum mismatch. Move the partial file out of $root before retrying."
        }
    }
    Move-Item -LiteralPath $part -Destination $out
}

$engine = Join-Path $root 'llama-b13368'
$server = Join-Path $engine 'llama-server.exe'
if (!(Test-Path -LiteralPath $engine)) {
    $zip = 'llama-b13368-bin-win-vulkan-x64.zip'
    Install-LocalFile 'Yste runtime' $zip "https://github.com/ggml-org/llama.cpp/releases/download/b13368/$zip" '77549767d85ad0fa04d8c5823394baad7b24ee032e2f444b065c65d51e125a07'
    $stage = Join-Path $root ([guid]::NewGuid().ToString())
    Expand-Archive -LiteralPath (Join-Path $root $zip) -DestinationPath $stage
    Move-Item -LiteralPath $stage -Destination $engine
}
if (!(Test-Path -LiteralPath $server) -or (Get-FileHash -LiteralPath $server).Hash -ne '489AC235AECB3E3778BC2D42DEC27D9EB06079CFFBD9471A3D20DC97DD68FAE2') {
    throw "Yste runtime is incomplete or modified. Move $engine to a backup location before retrying."
}
Install-LocalFile 'Normal' 'Qwen3-1.7B-Q8_0.gguf' 'https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/resolve/90862c4b9d2787eaed51d12237eafdfe7c5f6077/Qwen3-1.7B-Q8_0.gguf?download=true' '061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a'
Install-LocalFile 'Flash' 'Qwen3-0.6B-Q8_0.gguf' 'https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/23749fefcc72300e3a2ad315e1317431b06b590a/Qwen3-0.6B-Q8_0.gguf?download=true' '9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031'
Write-Host 'Normal and Flash are ready. Restart Webify and open the Yste chat.'
