#Requires -Version 5.1
[CmdletBinding()]
param([switch]$Checksums)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
Push-Location $root
try {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $dist = Join-Path $root 'dist'
    New-Item -ItemType Directory -Force -Path $dist | Out-Null
    $prefix = 'blood-agency-0.9.0-'
    $zip = Join-Path $dist ($prefix + 'source.zip')
    $temporary = $zip + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'
    $files = @('README.md','LICENSE','SECURITY.md','CONTRIBUTING.md','workspace.blood','build.sh','build.ps1','run.ps1','.gitignore','.gitattributes')
    $files += 'core/AGENTS.md','core/.gitignore','core/.gitattributes','desktop/agency.ico'
    $files += '.github/ISSUE_TEMPLATE/bug_report.md','.github/ISSUE_TEMPLATE/feature_request.md','.github/PULL_REQUEST_TEMPLATE.md'
    # Only direct children of source directories with an expected file type can enter the archive.
    $inputs = [ordered]@{
        'core' = '\.blood$'
        'cli' = '\.blood$'
        'desktop' = '\.blood$'
        'desktop/native' = '\.(inc|h)$'
        'docs' = '\.md$'
        'docs/screenshots' = '\.png$'
        'scripts' = '\.(ps1|mjs|sh)$'
        'tests' = '\.(mjs|ps1|sh|c)$'
        'voice' = '\.(cpp|txt)$'
        'browser-checks' = '^(package(-lock)?\.json|runner\.cjs)$'
        'documents' = '\.blood$'
        'assets' = '\.(txt|md|png|MIT|APACHE)$'
    }
    foreach ($folder in $inputs.Keys) {
        $items = Get-ChildItem -LiteralPath $folder -File -Force | Sort-Object Name
        foreach ($item in $items) {
            if ($item.Name -match $inputs[$folder] -and $item.Name -match '^[A-Za-z0-9_.-]+$') {
                $files += "$folder/$($item.Name)"
            }
        }
    }
    $archive = [System.IO.Compression.ZipFile]::Open($temporary,[IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($relative in $files | Sort-Object -Unique) {
            $file = Get-Item -LiteralPath (Join-Path $root $relative) -Force
            if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Refusing linked file $relative" }
            if (!$file.FullName.StartsWith("$root\",[StringComparison]::OrdinalIgnoreCase)) { throw "Unexpected location $relative" }
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$file.FullName,$relative,[IO.Compression.CompressionLevel]::Optimal)
        }
    } finally { $archive.Dispose() }
    Move-Item -LiteralPath $temporary -Destination $zip -Force
    Write-Output "Source archive includes $($files.Count) files."
    if ($Checksums) {
        $lines = foreach ($suffix in 'source.zip','windows-x64.zip','windows-cli-x64.zip','linux-x64.tar.gz','linux-cli-x64.tar.gz') {
            $name = $prefix + $suffix
            $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $dist $name)).Hash.ToLowerInvariant()
            "$hash  $name"
        }
        [IO.File]::WriteAllText((Join-Path $dist 'SHA256SUMS.txt'),($lines -join ([char]10)) + [char]10,[Text.Encoding]::ASCII)
        Write-Output $lines
    }
} finally { Pop-Location }
