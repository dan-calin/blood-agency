#Requires -Version 5.1
# Create a machine-local launcher inside the build directory. No startup registration.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'
$exe = Join-Path $dist 'windows-x64\Blood Agency.exe'
if (Test-Path -LiteralPath (Join-Path $dist 'windows-x64-0.9.0\.ready') -PathType Leaf) {
    $exe = Join-Path $dist 'windows-x64-0.9.0\Blood Agency.exe'
} elseif (Test-Path -LiteralPath (Join-Path $dist 'windows-x64-0.8.0\.ready') -PathType Leaf) {
    $exe = Join-Path $dist 'windows-x64-0.8.0\Blood Agency.exe'
} elseif (Test-Path -LiteralPath (Join-Path $dist 'windows-x64-0.7.0\.ready') -PathType Leaf) {
    $exe = Join-Path $dist 'windows-x64-0.7.0\Blood Agency.exe'
} elseif (Test-Path -LiteralPath (Join-Path $dist 'windows-x64-0.6.0\.ready') -PathType Leaf) {
    $exe = Join-Path $dist 'windows-x64-0.6.0\Blood Agency.exe'
}
if (!(Test-Path -LiteralPath $exe) -and (Test-Path -LiteralPath (Join-Path $dist 'windows-x64-0.5.0\.ready') -PathType Leaf)) {
    $exe = Join-Path $dist 'windows-x64-0.5.0\Blood Agency.exe'
}
if (!(Test-Path -LiteralPath $exe)) { throw 'Build the desktop first.' }
$pwsh = (Get-Command pwsh.exe -ErrorAction SilentlyContinue).Source
if (!$pwsh) { $pwsh = (Get-Command powershell.exe).Source }
$shell = New-Object -ComObject WScript.Shell
$path = Join-Path $dist 'Open Blood Agency.lnk'
$shortcut = $shell.CreateShortcut($path)
$shortcut.TargetPath = $pwsh
$shortcut.Arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -File "' + (Join-Path $root 'run.ps1') + '"'
$shortcut.IconLocation = "$exe,0"
$shortcut.WorkingDirectory = $root
$shortcut.Description = 'Blood Agency with project-local build tools'
$shortcut.Save()
$check = $shell.CreateShortcut($path)
if (!(Test-Path -LiteralPath $check.TargetPath) -or !$check.Arguments.Contains('run.ps1')) { throw 'Cannot validate launcher.' }
Write-Output "Created $path"
