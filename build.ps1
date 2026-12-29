#Requires -Version 5.1
[CmdletBinding()]
param([switch]$Dev, [switch]$Test, [switch]$CliOnly, [switch]$Archive, [switch]$SideBySide)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    & .\scripts\setup.ps1
    . .\scripts\Environment.ps1
    if (!(Get-Command blood.exe -ErrorAction SilentlyContinue)) { throw 'Blood 0.0.25 is required' }
    $mode = if ($Dev) { '--dev' } else { '--release' }
    $target = if ($Dev) { 'out' } elseif ($CliOnly) { 'dist\windows-cli-x64' } else { 'dist\windows-x64' }
    if ($SideBySide -and !$Dev -and !$CliOnly) { $target = 'dist\windows-x64-0.9.0' }
    if ($SideBySide -and !$Dev -and $CliOnly) { $target = 'dist\windows-cli-x64-0.9.0' }
    New-Item -ItemType Directory -Path $target -Force | Out-Null
    $versioned = $SideBySide -and !$Dev -and !$CliOnly
    $marker = Join-Path $target '.ready'
    if ($versioned -and (Test-Path -LiteralPath $marker)) { Remove-Item -LiteralPath $marker }
    $cli = Join-Path $target 'agency.exe'
    $desktop = Join-Path $target 'Blood Agency.exe'
    $docsReader = Join-Path $target 'documents'
    New-Item -ItemType Directory -Path $docsReader -Force | Out-Null
    Copy-Item -LiteralPath '.tools\documents\win\bin\pdfium.dll','.tools\documents\win\LICENSE' -Destination $docsReader -Force
    Copy-Item -LiteralPath '.tools\documents\win\licenses' -Destination $docsReader -Recurse -Force
    & blood.exe build documents.main $mode -o (Join-Path $docsReader 'agency-reader.exe')
    if ($LASTEXITCODE) { throw 'Local document reader build failed' }
    Copy-Item -LiteralPath '.tools\browser\blood-browser-windows-x64.exe' -Destination (Join-Path $target 'blood-browser.exe') -Force
    & node.exe scripts/web.mjs $target
    if ($LASTEXITCODE) { throw 'Browser check companion build failed' }
    Copy-Item -LiteralPath '.tools\browser\NOTICES.txt','assets\Blood-LICENSE.txt','assets\UNICODE-LICENSE.txt','assets\THIRD-PARTY-NOTICES.md' -Destination $target -Force
    if (!$Dev) {
        Copy-Item -LiteralPath 'README.md','LICENSE','SECURITY.md','CONTRIBUTING.md' -Destination $target -Force
        Copy-Item -LiteralPath 'docs' -Destination $target -Recurse -Force
    }
    & blood.exe build agencyctl.main $mode -o $cli
    if ($LASTEXITCODE) { throw 'CLI build failed' }
    if (!$CliOnly) {
        & node.exe scripts/voice.mjs $target
        if ($LASTEXITCODE) { throw 'Offline voice build failed' }
        & blood.exe build studio.main $mode -o $desktop
        if ($LASTEXITCODE) { throw 'Desktop build failed. Use a Windows SDK with Clang and the x64 MSVC libraries.' }
        # A separate tour works while another window owns the workspace.
        @('@echo off','start "" "%~dp0Blood Agency.exe" --tour') | Set-Content -LiteralPath (Join-Path $target 'Take a tour.cmd') -Encoding ASCII
    }
    if ($Test) {
        $packages = if ($CliOnly) { 'core','cli','documents' } else { 'core','cli','documents','desktop' }
        & blood.exe check @packages
        if ($LASTEXITCODE) { throw 'Blood checks failed' }
        & blood.exe lint @packages
        if ($LASTEXITCODE) { throw 'Blood lint failed' }
        & blood.exe test core --dev
        if ($LASTEXITCODE) { throw 'Core tests failed' }
        & node.exe tests/cli.mjs $cli
        if ($LASTEXITCODE) { throw 'CLI tests failed' }
        & node.exe tests/onboarding.mjs $cli
        if ($LASTEXITCODE) { throw 'First run and sharing tests failed' }
        & node.exe tests/visual-review.mjs $cli
        if ($LASTEXITCODE) { throw 'Optional visual review tests failed' }
        & node.exe tests/context.mjs $cli
        if ($LASTEXITCODE) { throw 'Context and archive tests failed' }
        & node.exe tests/messages.mjs $cli
        if ($LASTEXITCODE) { throw 'Composer tests failed' }
        & node.exe tests/interactive.mjs $cli
        if ($LASTEXITCODE) { throw 'Interactive queue failed' }
        & node.exe tests/media-size.mjs $cli
        if ($LASTEXITCODE) { throw 'Large image transport failed' }
        & node.exe tests/inspection.mjs $cli
        if ($LASTEXITCODE) { throw 'Attachment inspection or per-agent model configuration failed' }
        & node.exe tests/boundaries.mjs $cli
        if ($LASTEXITCODE) { throw 'Attachment limit checks failed' }
        & node.exe tests/documents.mjs $cli
        if ($LASTEXITCODE) { throw 'Local document tests failed' }
        & node.exe tests/agency.mjs $cli
        if ($LASTEXITCODE) { throw 'Agency tests failed' }
        & node.exe tests/deliveries.mjs $cli --legacy
        if ($LASTEXITCODE) { throw 'Delivery links or workspace compatibility tests failed' }
        & node.exe tests/progress.mjs $cli
        if ($LASTEXITCODE) { throw 'Persistent loop test failed' }
        & node.exe tests/web.mjs $cli
        if ($LASTEXITCODE) { throw 'Browser delivery workflow failed' }
        & node.exe tests/browser.mjs $cli
        if ($LASTEXITCODE) { throw 'Offline browser checks failed' }
        & node.exe tests/recovery.mjs $cli
        if ($LASTEXITCODE) { throw 'Recovery tests failed' }
        & node.exe tests/repository.mjs $cli git
        if ($LASTEXITCODE) { throw 'Git diff checks failed' }
        & node.exe tests/repository.mjs $cli node --empty
        if ($LASTEXITCODE) { throw 'Empty suite detection failed' }
        & node.exe tests/repository.mjs $cli node --unchanged
        if ($LASTEXITCODE) { throw 'Baseline failure detection failed' }
        & node.exe tests/repository.mjs $cli node --mutate
        if ($LASTEXITCODE) { throw 'Repository tests failed' }
        & node.exe tests/repository.mjs $cli blood
        if ($LASTEXITCODE) { throw 'Blood repository tests failed' }
        if (!$CliOnly) {
            $cc = if ($env:BLOOD_CC) { $env:BLOOD_CC } else { 'clang.exe' }
            New-Item -ItemType Directory -Path 'out' -Force | Out-Null
            & $cc -std=c23 -O1 -Wall -Wextra -o out/transfer-win.exe tests/transfer-win.c -lshell32 -lole32 -luuid -luser32 -lgdi32
            if ($LASTEXITCODE) { throw 'Native transfer test build failed' }
            & .\out\transfer-win.exe
            if ($LASTEXITCODE) { throw 'Win32 transfer tests failed' }
            & node.exe tests/voice.mjs $cli
            if ($LASTEXITCODE) { throw 'Local transcription tests failed' }
            & node.exe tests/voice-gpu.mjs $cli
            if ($LASTEXITCODE) { throw 'Voice device tests failed' }
            & blood.exe test desktop --dev
            if ($LASTEXITCODE) { throw 'UI tests failed' }
            & $cc -std=c23 -O1 -Wall -Wextra -o out/voice-fixture.exe tests/voice-fixture.c
            if ($LASTEXITCODE) { throw 'Voice protocol fixture build failed' }
            & .\tests\windows-ui.ps1 -App $desktop -Cli $cli -VoiceFixture out/voice-fixture.exe
        }
    }
    if ($Archive -and !$Dev) {
        $name = if ($CliOnly) { 'blood-agency-0.9.0-windows-cli-x64.zip' } else { 'blood-agency-0.9.0-windows-x64.zip' }
        $zip = Join-Path 'dist' $name
        $members = @('agency.exe','blood-browser.exe','NOTICES.txt','Blood-LICENSE.txt','UNICODE-LICENSE.txt','THIRD-PARTY-NOTICES.md','README.md','LICENSE','SECURITY.md','CONTRIBUTING.md','docs','documents','browser-checks')
        if (!$CliOnly) { $members += 'Blood Agency.exe','Take a tour.cmd' }
        $paths = $members | ForEach-Object { Join-Path $target $_ }
        Compress-Archive -LiteralPath $paths -DestinationPath $zip -CompressionLevel Optimal -Force
        if (!$CliOnly) {
            # Include the independent CPU worker and optional GPU worker. Ship Small only.
            Add-Type -AssemblyName System.IO.Compression.FileSystem
            $archiveFile = [IO.Compression.ZipFile]::Open((Resolve-Path -LiteralPath $zip).Path,[IO.Compression.ZipArchiveMode]::Update)
            try {
                $voiceFiles = @('agency-voice.exe','ggml-small-q5_1.bin','WHISPER-MODEL-LICENSE.txt','WHISPER-CPP-LICENSE.txt','MINIAUDIO-LICENSE.txt')
                if (Test-Path -LiteralPath (Join-Path $target 'voice\agency-voice-vulkan.exe')) { $voiceFiles += 'agency-voice-vulkan.exe' }
                foreach ($file in $voiceFiles) {
                    $item = Get-Item -LiteralPath (Join-Path $target "voice\$file")
                    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Refusing linked file $file" }
                    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archiveFile,$item.FullName,"voice/$file",[IO.Compression.CompressionLevel]::Fastest)
                }
            } finally { $archiveFile.Dispose() }
        }
        Get-FileHash -LiteralPath $zip
    }
    if ($versioned) { Set-Content -LiteralPath $marker -Value '0.9.0' -Encoding Ascii }
    Write-Output "Built $target"
} finally { Pop-Location }
