# Requires Windows PowerShell 5.1 or PowerShell 7. No network, admin or runtime mods.
[CmdletBinding()]
param([ValidateSet('Status','Install','Remove')][string]$Action='Status')
$ErrorActionPreference = 'Stop'
$profileRoot = Join-Path $env:LOCALAPPDATA 'larp\data\7952987A'
if (!(Test-Path -LiteralPath "$profileRoot\settings.ini" -PathType Leaf)) {
    throw 'Start regular Vice Visor Play once, then close the game. The regular settings file could not be found.'
}
if ($Action -ne 'Status' -and (Get-Process -Name vodka,larp,ViceVisor-Launch -ErrorAction SilentlyContinue)) {
    throw 'Close VODKA and the launcher normally before changing the Garage.'
}
. "$PSScriptRoot\GaragePack.ps1"
Update-EmotoGarage -Folder "$profileRoot\ram-assist" -Action $Action
