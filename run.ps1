#Requires -Version 5.1
[CmdletBinding(PositionalBinding=$false)]
param([switch]$Cli, [switch]$Tour, [UInt64]$OpenTask, [UInt64]$OpenFile, [Parameter(ValueFromRemainingArguments=$true)][string[]]$Parameters)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'scripts\Environment.ps1')
$folder = Join-Path $PSScriptRoot 'dist\windows-x64'
$program = if ($Cli) { 'agency.exe' } else { 'Blood Agency.exe' }
$exe = Join-Path $folder $program
# Changing the launch target only after a complete build keeps an open older copy usable.
foreach ($version in '0.5.0','0.6.0','0.7.0','0.8.0','0.9.0') {
    $side = Join-Path $PSScriptRoot "dist\windows-x64-$version"
    $candidate = Join-Path $side $program
    if ((Test-Path -LiteralPath (Join-Path $side '.ready') -PathType Leaf) -and
        (Test-Path -LiteralPath $candidate -PathType Leaf) -and
        (!(Test-Path -LiteralPath $exe) -or (Get-Item -LiteralPath $candidate).LastWriteTimeUtc -gt (Get-Item -LiteralPath $exe).LastWriteTimeUtc)) {
        $folder = $side
        $exe = $candidate
    }
}
if (!(Test-Path -LiteralPath $exe)) { & (Join-Path $PSScriptRoot 'build.ps1') }
if ($Tour -and $Cli) {
    & $exe tour @Parameters
    exit $LASTEXITCODE
}
if ($Cli) {
    & $exe @Parameters
    exit $LASTEXITCODE
}
if ($Tour) {
    Start-Process -FilePath $exe -WorkingDirectory $folder -ArgumentList '--tour' -WindowStyle Normal
} elseif ($OpenFile -or $OpenTask) {
    $target = if ($OpenFile) { "--file $OpenFile" } else { "--task $OpenTask" }
    Start-Process -FilePath $exe -WorkingDirectory $folder -ArgumentList $target -WindowStyle Normal
} else {
    Start-Process -FilePath $exe -WorkingDirectory $folder -WindowStyle Normal
}
