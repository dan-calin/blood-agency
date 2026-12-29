#Requires -Version 5.1
[CmdletBinding()]
param([switch]$SkipUI)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Environment.ps1')
function Get-AgencyDownload {
    param([string]$Uri, [string]$File, [string]$Digest)
    if ((Test-Path -LiteralPath $File) -and (Get-FileHash -LiteralPath $File).Hash -eq $Digest) { return }
    $tmp = "$File.part"
    & curl.exe -q -fsSL --retry 2 --max-time 240 --proto '=https' --proto-redir '=https' $Uri -o $tmp
    if ($LASTEXITCODE -ne 0 -or (Get-FileHash -LiteralPath $tmp).Hash -ne $Digest) { throw "Download or checksum failure for $File" }
    Move-Item -LiteralPath $tmp -Destination $File -Force
}
Push-Location $script:AgencyRoot
try {
    New-Item -ItemType Directory -Force -Path '.tools','.tools\browser' | Out-Null
    $version = if (Get-Command blood.exe -ErrorAction SilentlyContinue) { (& blood.exe --version | Out-String) } else { '' }
    if ($version -notmatch '^blood 0\.0\.25\b') {
        $zip = '.tools\blood-0.0.25-windows-x86_64.zip'
        Get-AgencyDownload 'https://github.com/anomalyco/blood/releases/download/v0.0.25/blood-0.0.25-windows-x86_64.zip' $zip '5a1b0c39c73243f5371d05e60f9f9880255f1d8e3b5069a86c4c77f4bf81b914'
        Expand-Archive -LiteralPath $zip -DestinationPath '.tools\blood' -Force
    }
    if (!(Test-Path -LiteralPath 'pkg\zip\package.blood') -or !(Test-Path -LiteralPath 'pkg\xml\package.blood') -or
            (!$SkipUI -and (!(Test-Path -LiteralPath 'pkg\ui\app\package.blood') -or !(Test-Path -LiteralPath 'pkg\image\package.blood')))) {
        $commit = '427981f4d5a53da52eaa1f70b75170bd23c2de46'
        if (!(Test-Path -LiteralPath '.tools\source\.git')) {
            & git.exe -c core.autocrlf=false -c core.symlinks=false clone --depth 1 --branch v0.0.25 --quiet https://github.com/anomalyco/blood.git .tools/source
            if ($LASTEXITCODE) { throw 'Blood source download failed' }
        }
        if ((& git.exe -C .tools/source rev-parse HEAD) -ne $commit) { throw 'Unexpected Blood revision' }
        & git.exe -C .tools/source archive --format=tar --output=../ui.tar HEAD pkg/abi pkg/color pkg/gpu pkg/image pkg/motion pkg/verify pkg/ui pkg/zip pkg/xml
        if ($LASTEXITCODE) { throw 'Cannot create the Blood UI archive' }
        # The upstream guide program explicitly requires no other app in this workspace.
        & tar.exe -xf .tools/ui.tar --exclude 'pkg/ui/app/guide_tests.blood'
        if ($LASTEXITCODE) { throw 'Cannot unpack Blood UI' }
    }
    if (!$SkipUI) {
        & node.exe scripts/transfers.mjs
        if ($LASTEXITCODE) { throw 'Native file transfer setup failed' }
    }
    $base = 'https://github.com/context-dot-dev/blood-browser/releases/download/v0.1.12'
    New-Item -ItemType Directory -Force -Path '.tools\documents\win','documents\native' | Out-Null
    Get-AgencyDownload 'https://github.com/bblanchon/pdfium-binaries/releases/download/chromium/8230/pdfium-win-x64.tgz' '.tools\documents\pdfium-win-x64.tgz' '87e9e231c61305fb571cd18e2fa19f9d95a2f3604bd2214a82153da9bfaebdfa'
    & tar.exe -xzf '.tools\documents\pdfium-win-x64.tgz' -C '.tools\documents\win'
    if ($LASTEXITCODE) { throw 'PDFium extraction failed' }
    Copy-Item -LiteralPath '.tools\documents\win\lib\pdfium.dll.lib' -Destination 'documents\native\pdfium.lib' -Force
    Get-AgencyDownload "$base/blood-browser-windows-x64.exe" '.tools\browser\blood-browser-windows-x64.exe' 'b83a2c8b4466dac694748d11e6264b6a1f3d762da2c1067ee7c26942cd97e499'
    Get-AgencyDownload "$base/NOTICES.txt" '.tools\browser\NOTICES.txt' '2ef435368d05f715096a22e47b72403b9463c4f77eb0a943deffbf5bb77ee3f6'
} finally { Pop-Location }
