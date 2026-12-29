# Dot-source this file from the repository root. All environment changes are process-local.
$script:AgencyRoot = Split-Path -Parent $PSScriptRoot
$toolRoot = Join-Path $script:AgencyRoot '.tools'
$bloodHome = Join-Path $env:LOCALAPPDATA 'Programs\Blood\bin'
if (Test-Path -LiteralPath (Join-Path $bloodHome 'blood.exe')) { $env:PATH = "$bloodHome;$env:PATH" }
if (Test-Path -LiteralPath "$toolRoot\blood\bin\blood.exe") { $env:PATH = "$toolRoot\blood\bin;$env:PATH" }
if (Test-Path -LiteralPath "$toolRoot\llvm\bin\clang.exe") {
    $env:PATH = "$toolRoot\llvm\bin;$env:PATH"
    $env:BLOOD_CC = "$toolRoot\llvm\bin\clang.exe"
}
$msvc = "$toolRoot\crt\Contents\VC\Tools\MSVC\14.44.35207"
$sdk = "$toolRoot\sdk\c"
$includeRoot = "$sdk\Include\10.0.26100.0"
if ((Test-Path -LiteralPath "$msvc\lib\x64") -and (Test-Path -LiteralPath "$includeRoot\um")) {
    $env:LIB = "$msvc\lib\x64;$sdk\um\x64;$sdk\ucrt\x64"
    $env:INCLUDE = "$msvc\include;$includeRoot\um;$includeRoot\ucrt;$includeRoot\shared;$includeRoot\winrt;$includeRoot\cppwinrt"
}
# The Codex desktop runtime may be the only installed copy of Git or Node.
if (!(Get-Command git.exe -ErrorAction SilentlyContinue) -or !(Get-Command node.exe -ErrorAction SilentlyContinue)) {
    $paths = @()
    if (Get-Command Get-AppxPackage -ErrorAction SilentlyContinue) {
        $runtime = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' -ErrorAction SilentlyContinue |
            Sort-Object Version -Descending | Select-Object -First 1
        if ($runtime -and $runtime.InstallLocation) {
            $base = Join-Path $runtime.InstallLocation 'dependencies\native'
            foreach ($dir in @('git\cmd','..\node\bin','node','node\bin','')) {
                $folder = Join-Path $base $dir
                if (Test-Path -LiteralPath $folder) { $paths += $folder }
            }
        }
    }
    if ($paths.Count) { $env:PATH += ';' + ($paths -join ';') }
}
