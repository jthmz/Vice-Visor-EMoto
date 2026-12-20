#requires -Version 5.1
<#
.SYNOPSIS
Prepare the optional Vice Visor dashboard in a new, unpublished staging folder.
.DESCRIPTION
-Check validates the offline build inputs without needing a staging directory.
The caller validates the game version, populates Stage\runtime, then invokes
this tool without -Check. Publishing the completed stage belongs to the caller.
#>
[CmdletBinding()]
param([string]$Stage, [string]$GameExe, [switch]$Check)
$ErrorActionPreference = 'Stop'

function Assert-DashboardPath([string]$Path) {
    if ($Path -notmatch '^[A-Za-z]:\\[^:*?"<>|\r\n]+$' -or
        [IO.DriveInfo]::new($Path.Substring(0,3)).DriveType -eq 'Network') {
        throw "Expected a local path. Check $Path"
    }
    for ($p=$Path; $p; $p=[IO.Path]::GetDirectoryName($p)) {
        if ([IO.File]::GetAttributes($p) -band [IO.FileAttributes]::ReparsePoint) {
            throw "Dashboard setup cannot use a linked path. Check $p"
        }
    }
}
function Assert-DashboardInput([string]$Path) {
    if (![IO.File]::Exists($Path) -or [IO.FileInfo]::new($Path).Length -eq 0) {
        throw "Missing dashboard input. Check $Path"
    }
    Assert-DashboardPath $Path
}
function Assert-DashboardPin([string]$Path, [long]$Length, [string]$Hash, [switch]$ReadBack) {
    Assert-DashboardInput $Path
    $file = [IO.File]::OpenRead($Path)
    try {
        $sha = [Security.Cryptography.SHA256]::Create()
        try { $digest = [BitConverter]::ToString($sha.ComputeHash($file)).Replace('-','') }
        finally { $sha.Dispose() }
        if ($file.Length -ne $Length -or $digest -ne $Hash) {
            throw "Unexpected size or SHA-256 for $Path. Use the matching Vice Visor 0.4.4 package."
        }
        # Preserve the exact signed receipt bytes from this same open file.
        if ($ReadBack) {
            $file.Position = 0
            $copy = [IO.MemoryStream]::new()
            try {
                $file.CopyTo($copy)
                return ,$copy.ToArray()
            } finally { $copy.Dispose() }
        }
    } finally { $file.Dispose() }
}
function Write-DashboardFile([string]$Path, [byte[]]$Bytes) {
    Assert-DashboardPath ([IO.Path]::GetDirectoryName($Path))
    $file = [IO.File]::Open($Path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try { $file.Write($Bytes,0,$Bytes.Length) }
    finally { $file.Dispose() }
}

$bundle = Join-Path $PSScriptRoot 'dashboard-source'
$desktop = Join-Path $bundle 'launcher\desktop'
$build = Join-Path $bundle 'scripts\Install-ViceVisorShortcut.ps1'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
Assert-DashboardInput $compiler
Assert-DashboardInput $build
Assert-DashboardInput "$bundle\crates\larp-gpu\src\overlay\visor\mascot.rgba"
Assert-DashboardPin "$bundle\launcher\ReleaseKey.xml" 584 'ABF51165F60F0288DD75D5BFFA21574AD046EC0D1C57696C7C5242DC3A374A4C'
$receipt = Assert-DashboardPin "$bundle\vice-visor.json" 953 '7D4F36CEA8B527C5AC2F42B35A5E2DEBACB42781B4A35556DF215296FA266B97' -ReadBack
foreach ($name in 'ViceVisor.cs','Updates.cs','Home.cs','Cover.cs','RuntimePanel.cs','LarpCity.cs',
    'RuntimeFiles.cs','SourceBuild.cs','ViceVisor-Sunset.ico','ViceVisor-Mods.ico') {
    Assert-DashboardInput "$desktop\$name"
}
$mods = @('Arcade.cs','Artwork.cs','Coast.cs','Gallery.cs','Lookbook.cs','Manager.cs','MandyPlay.cs',
    'Mascot.cs','ModsHome.cs','ModStore.cs','Opening.cs','Outfits.cs','SwapSettings.cs','Tile.cs')
foreach ($name in $mods) { Assert-DashboardInput "$desktop\mods\$name" }
# The build script includes every C# source in mods. Reject unexpected extras.
foreach ($file in Get-ChildItem -LiteralPath "$desktop\mods" -File -Filter '*.cs') {
    if ($file.Name -notin $mods) { throw "Unexpected dashboard source $($file.Name)." }
}
foreach ($slot in 1..9) { Assert-DashboardInput "$desktop\mods\gallery\mandy-0$slot.jpg" }
if ($Check) {
    Write-Host 'Dashboard compiler, source files, release key and 0.4.4 receipt verified.'
    return
}

if ([string]::IsNullOrWhiteSpace($Stage) -or [string]::IsNullOrWhiteSpace($GameExe)) {
    throw 'Provide -Stage and -GameExe to prepare a dashboard.'
}
$root = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Stage).TrimEnd('\')
$game = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($GameExe)
if (![IO.Directory]::Exists($root) -or ![IO.File]::Exists($game) -or
    [IO.Path]::GetFileName($game) -ne 'game_scarlett_master.exe') {
    throw 'A new staging directory and the validated offline game path are required.'
}
Assert-DashboardPath $root
Assert-DashboardPath $game
foreach ($profile in 'ViceVisor','ViceVisor-EMoto','AmericasLauncher') {
    $live = Join-Path $env:LOCALAPPDATA $profile
    if ($root -eq $live -or $root.StartsWith("$live\",[StringComparison]::OrdinalIgnoreCase)) {
        throw 'Build the dashboard in a new staging directory outside existing profiles.'
    }
}
$runtime = Join-Path $root 'runtime'
foreach ($target in 'ViceVisor-Launch.exe','ViceVisor-Mods.exe','ViceVisor-Sunset.ico',
    'game.json','installed.json','runtime\vice-visor-local.txt') {
    if (Test-Path -LiteralPath "$root\$target") { throw "Staging would overwrite $target." }
}
Assert-DashboardPin "$runtime\vodka.exe" 39432192 '8F21708D13605713D3015166D06D0E857CB0947FE6A52A2C501DD3B7E90FA804'
Assert-DashboardPin "$runtime\mods\ViceVisor.asi" 283648 '1AA538EA03B93F3BE38503C4C8087F6ACC836ADE1EE2004A6148BCED6341E23B'
Assert-DashboardPin "$runtime\mods\ViceHook.dll" 1090560 '09A195F4CA558CF93AC284F2EFB161A5BD6958C11A4FDE89C2E689F049151541'

$preferences = [ordered]@{ GameExe=$game; GameFolder=[IO.Path]::GetDirectoryName($game) } | ConvertTo-Json -Compress
$utf8 = [Text.UTF8Encoding]::new($false)
Write-Host 'Building the optional Vice Visor dashboard locally.'
& $build -BuildOnly -OutputDirectory $root | ForEach-Object { Write-Host $_ }
foreach ($target in 'ViceVisor-Launch.exe','ViceVisor-Mods.exe','ViceVisor-Sunset.ico') {
    Assert-DashboardInput "$root\$target"
}
Write-DashboardFile "$root\game.json" ($utf8.GetBytes($preferences))
Write-DashboardFile "$runtime\vice-visor-local.txt" ($utf8.GetBytes('Vice Visor private runtime.'))
Write-DashboardFile "$root\installed.json" $receipt
Write-Host 'Dashboard staged with the verified Vice Visor 0.4.4 game pair.'
