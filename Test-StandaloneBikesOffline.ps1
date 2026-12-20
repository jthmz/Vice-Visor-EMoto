#requires -Version 5.1
<#
.SYNOPSIS
Exercise an offline E-Moto installation and Play preflight in a disposable profile.
.DESCRIPTION
Supply local release assets, a compatible runtime and your offline game executable.
The game and runtime are read only. No downloads, game launch or real profile changes.
.EXAMPLE
.\Test-StandaloneBikesOffline.ps1 -PackageDirectory 'D:\vice-visor-v0.4.4' -SourceDirectory 'D:\VODKA\target\release' -GameExe 'D:\game\game_scarlett_master.exe'
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateNotNullOrEmpty()][string]$PackageDirectory,
    [Parameter(Mandatory)][ValidateNotNullOrEmpty()][string]$SourceDirectory,
    [Parameter(Mandatory)][ValidateNotNullOrEmpty()][string]$GameExe
)
$ErrorActionPreference = 'Stop'
$installer = Join-Path $PSScriptRoot 'tools\Install-StandaloneBikes.ps1'
$inputs = @{
    PackageDirectory = (Get-Item -LiteralPath $PackageDirectory).FullName
    SourceDirectory = (Get-Item -LiteralPath $SourceDirectory).FullName
    GameExe = (Get-Item -LiteralPath $GameExe).FullName
}
$original = $env:LOCALAPPDATA
$parent = (Get-Item -LiteralPath ([IO.Path]::GetTempPath())).FullName
$leaf = 'ViceVisor E-Moto offline ' + [Guid]::NewGuid().ToString('N')
$sandbox = [IO.Path]::GetFullPath((Join-Path $parent $leaf))
$profileDir = Join-Path $sandbox 'ViceVisor-EMoto'
$runtime = Join-Path $profileDir 'runtime'
$cases = 0
function Assert-OfflineResult($ok, [string]$label) {
    if (!$ok) { throw "Failed: $label" }
    $script:cases++
}

# A unique local directory with a space in its path also exercises quoting.
# No user-supplied path is used for cleanup.
[void](New-Item -ItemType Directory -Path $sandbox -ErrorAction Stop)
try {
    $env:LOCALAPPDATA = $sandbox
    $before = @(& $installer @inputs -Check -PassThru)
    Assert-OfflineResult ($before.Count -eq 1 -and $before[0] -is [pscustomobject] -and
        $before[0].Installed -is [bool] -and !$before[0].Installed) 'first setup result'
    Assert-OfflineResult ($before[0].ProfileDirectory -eq $profileDir -and
        $before[0].GameExe -eq $inputs.GameExe -and $before[0].SourceDirectory -eq $inputs.SourceDirectory) 'setup isolation'
    Assert-OfflineResult (!(Test-Path -LiteralPath $profileDir)) 'preflight did not install'

    # PackageDirectory is mandatory. The installer checks pinned hashes before
    # copying and then verifies all copies before moving the staging directory.
    & $installer @inputs
    $entries = @(Get-ChildItem -LiteralPath $sandbox -Force)
    Assert-OfflineResult ($entries.Count -eq 1 -and $entries[0].FullName -eq $profileDir) 'no unfinished stage'
    $after = @(& $installer -Play -Check -PassThru)
    Assert-OfflineResult ($after.Count -eq 1 -and $after[0] -is [pscustomobject] -and
        $after[0].Installed -is [bool] -and $after[0].Installed) 'one installed result'
    Assert-OfflineResult ($after[0].GameExe -eq $inputs.GameExe -and
        $after[0].SourceDirectory -eq $runtime -and $after[0].ProfileDirectory -eq $profileDir) 'Play checks the isolated copy'

    foreach ($folder in 'data','cache') {
        $directory = Join-Path $profileDir $folder
        Assert-OfflineResult ([IO.Directory]::Exists($directory) -and
            @(Get-ChildItem -LiteralPath $directory -Force).Count -eq 0) "empty $folder"
    }
    $mods = @(Get-ChildItem -LiteralPath "$runtime\mods" -Force | Sort-Object Name)
    Assert-OfflineResult (($mods.Name -join '|') -eq 'ViceHook.dll|ViceVisor.asi') 'only the two approved mods'
    $notice = Join-Path $inputs.PackageDirectory 'THIRD-PARTY-NOTICES.txt'
    if ([IO.File]::Exists($notice)) {
        Assert-OfflineResult ((Get-FileHash -LiteralPath $notice).Hash -eq
            (Get-FileHash -LiteralPath "$runtime\THIRD-PARTY-NOTICES.txt").Hash) 'notices copied'
    } else {
        Assert-OfflineResult ([IO.File]::Exists("$profileDir\Notices-link.txt")) 'offline notices link'
    }
    $copied = @(Get-ChildItem -LiteralPath $runtime -File -Recurse -Force).Count
} finally {
    $env:LOCALAPPDATA = $original
    $owned = Get-Item -LiteralPath $sandbox -Force
    if ($owned.FullName -ne $sandbox -or $owned.Name -ne $leaf -or
        $owned.Parent.FullName.TrimEnd('\') -ne $parent.TrimEnd('\') -or
        ($owned.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Unexpected test folder, inspect manually: $sandbox"
    }
    Remove-Item -LiteralPath $owned.FullName -Recurse -Force
}
Assert-OfflineResult ($env:LOCALAPPDATA -eq $original -and !(Test-Path -LiteralPath $sandbox)) 'restored environment and removed test profile'
Write-Host "$cases offline checks passed. Verified $copied runtime files. No game launched."
