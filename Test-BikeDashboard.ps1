#requires -Version 5.1
<#
.SYNOPSIS
Exercise the full dashboard wizard and its launch plan in a disposable profile.
.DESCRIPTION
Run in Windows PowerShell with the matching Vice-Visor checkout next to this one.
Uses the extracted setup, its pinned downloads and the system C# compiler. Only
the rebuilt test launcher runs, with --check. Never starts the game or updater.
.EXAMPLE
.\Test-BikeDashboard.ps1 -SetupDirectory C:\Tests\Setup -GameExe 'D:\Games\game_scarlett_master.exe'
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateNotNullOrEmpty()][string]$SetupDirectory,
    [Parameter(Mandatory)][ValidateNotNullOrEmpty()][string]$GameExe
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSEdition -ne 'Desktop') { throw 'Run this test with Windows PowerShell 5.1.' }

function Assert-BikeDashboardIdle {
    $busy = @(Get-Process | Where-Object { $_.ProcessName -in 'vodka','larp','game_scarlett_master',
        'ViceVisor-Launch','ViceVisor-Mods','ViceVisor','AmericasLauncher','Americas Launcher' })
    if ($busy.Count) { throw "Close the game and launchers before testing. Running $($busy.ProcessName -join ', ')" }
}
function Get-BikeDigest([string]$Path) {
    (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash
}
function Get-BikeTree([string]$Root) {
    $lines = foreach ($entry in Get-ChildItem -LiteralPath $Root -Force -Recurse | Sort-Object FullName) {
        if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked test input $($entry.FullName)" }
        # Directory timestamps may settle after staging moves on NTFS. Compare
        # every directory name plus each file's write timestamp and content.
        if ($entry.PSIsContainer) { "$($entry.FullName) directory" }
        else { "$($entry.FullName) $($entry.LastWriteTimeUtc.Ticks) $(Get-BikeDigest $entry.FullName)" }
    }
    $lines -join [Environment]::NewLine
}
function Get-BikeLiveState([string]$Local) {
    # Only metadata on existing user files. No reading of player saves or settings.
    $lines = foreach ($item in 'ViceVisor','ViceVisor\game.json','ViceVisor\installed.json',
        'ViceVisor\runtime','ViceVisor-EMoto','AmericasLauncher','AmericasLauncher\config.json',
        'larp\data','larp\data\7952987A\saves') {
        $path = Join-Path $Local $item
        if (Test-Path -LiteralPath $path) { "$item $([IO.File]::GetLastWriteTimeUtc($path).Ticks)" }
    }
    $lines -join [Environment]::NewLine
}
function Invoke-BikeDashboardSetup([string]$Installer, [string]$Game) {
    Assert-BikeDashboardIdle
    $ps = [PowerShell]::Create()
    try {
        $null = $ps.AddCommand($Installer).AddParameter('GameExe',$Game).AddParameter('Dashboard',$true)
        $job = $ps.BeginInvoke()
        $null = $ps.EndInvoke($job)
        if ($ps.HadErrors) { throw ($ps.Streams.Error -join [Environment]::NewLine) }
    } finally {
        foreach ($line in $ps.Streams.Information) { Write-Host $line.MessageData }
        $ps.Dispose()
    }
}

Assert-BikeDashboardIdle
$setup = (Get-Item -LiteralPath $SetupDirectory).FullName
$game = (Get-Item -LiteralPath $GameExe).FullName
$tools = Join-Path $setup 'tools'
$src = Join-Path $tools 'dashboard-source'
$installer = Join-Path $tools 'Install-StandaloneBikes.ps1'
$desk = Join-Path (Split-Path -Parent $PSScriptRoot) 'Vice-Visor'
if (![IO.Directory]::Exists($desk)) { throw 'The matching local Vice-Visor checkout is required.' }
$packageBefore = Get-BikeTree $setup
$gameBefore = Get-BikeDigest $game
# Do not invoke or compile arbitrary code from an extracted archive.
foreach ($name in 'Install-StandaloneBikes.ps1','New-BikeDashboard.ps1','Save-BikePrerequisites.ps1') {
    if ((Get-BikeDigest "$tools\$name") -ne (Get-BikeDigest "$PSScriptRoot\tools\$name")) {
        throw "Installer differs from the reviewed checkout. Check $name"
    }
}
foreach ($file in Get-ChildItem -LiteralPath $src -Recurse -File -Force) {
    $name = $file.FullName.Substring($src.Length + 1)
    if ($name -eq 'vice-visor.json') { continue } # Pinned by New-BikeDashboard.ps1.
    if ((Get-BikeDigest $file.FullName) -ne (Get-BikeDigest "$desk\$name")) {
        throw "Dashboard source differs from the reviewed checkout. Check $name"
    }
}

$real = $env:LOCALAPPDATA
$liveBefore = Get-BikeLiveState $real
$oldTemp = $env:TEMP
$oldTmp = $env:TMP
$parent = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
$leaf = 'VV Dashboard ' + [Guid]::NewGuid().ToString('N')
$sandbox = Join-Path $parent $leaf
$local = Join-Path $sandbox 'Local'
$profileDir = Join-Path $local 'ViceVisor'
$runtime = Join-Path $profileDir 'runtime'
[void](New-Item -ItemType Directory -Path $sandbox -ErrorAction Stop)
try {
    $env:LOCALAPPDATA = [IO.Directory]::CreateDirectory($local).FullName
    $env:TEMP = [IO.Directory]::CreateDirectory("$sandbox\Temp").FullName
    $env:TMP = $env:TEMP
    $plan = @(& $installer -Dashboard -GameExe $game -Check -PassThru)
    if ($plan.Count -ne 1 -or !$plan[0].Dashboard -or !$plan[0].Fresh -or $plan[0].Installed -or
        $plan[0].GameExe -ne $game -or $plan[0].ProfileDirectory -ne $profileDir -or
        [IO.Directory]::GetFileSystemEntries($local).Length) { throw 'Unexpected clean dashboard preflight.' }
    Invoke-BikeDashboardSetup $installer $plan[0].GameExe
    $config = [IO.File]::ReadAllText("$profileDir\game.json") | ConvertFrom-Json
    if ($config.GameExe -ne $game -or $config.GameFolder -ne [IO.Path]::GetDirectoryName($game) -or
        [IO.File]::ReadAllText("$runtime\vice-visor-local.txt") -cne 'Vice Visor private runtime.' -or
        (Get-BikeDigest "$profileDir\installed.json") -ne (Get-BikeDigest "$src\vice-visor.json")) {
        throw 'Private game path, marker or signed receipt mismatch.'
    }
    foreach ($name in 'ViceVisor-Launch.exe','ViceVisor-Mods.exe','ViceVisor-Sunset.ico') {
        if ([IO.FileInfo]::new("$profileDir\$name").Length -eq 0) { throw "Empty dashboard file $name" }
    }
    Write-Host '[PASS] Wizard installed a private dashboard with the expected game, marker and receipt.'
    $before = Get-BikeTree $profileDir
    try {
        Invoke-BikeDashboardSetup $installer $game
        throw 'Installer accepted an existing dashboard.'
    } catch {
        if ($_.Exception.Message -notlike '*Vice Visor already has a folder*') { throw }
    }
    $after = Get-BikeTree $profileDir
    if ($after -cne $before) {
        Compare-Object ($before -split '\r?\n') ($after -split '\r?\n') | Select-Object -First 6 | Format-List
        throw 'Existing dashboard was changed by reinstall.'
    }
    Write-Host '[PASS] Reinstall refused without changing any installed file.'

    # Windows special folders ignore an environment-only LOCALAPPDATA change.
    # Substitute that one expression in a private build. Never run the installed EXE.
    Assert-BikeDashboardIdle
    $copy = Join-Path $sandbox 'Source'
    Copy-Item -LiteralPath $src -Destination $copy -Recurse
    $entry = "$copy\launcher\desktop\ViceVisor.cs"
    $code = [IO.File]::ReadAllText($entry)
    $needle = 'Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)'
    if ([regex]::Matches($code,[regex]::Escape($needle)).Count -ne 1) { throw 'Expected exactly one profile lookup.' }
    [IO.File]::WriteAllText($entry, $code.Replace($needle,'Environment.GetEnvironmentVariable("LOCALAPPDATA")'))
    $output = Join-Path $sandbox 'Check'
    & "$copy\scripts\Install-ViceVisorShortcut.ps1" -BuildOnly -OutputDirectory $output
    Assert-BikeDashboardIdle
    $start = [Diagnostics.ProcessStartInfo]::new()
    $start.FileName = "$output\ViceVisor-Launch.exe"
    $start.Arguments = '--check'
    $start.WorkingDirectory = $output
    $start.EnvironmentVariables['LOCALAPPDATA'] = $local
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.WindowStyle = [Diagnostics.ProcessWindowStyle]::Hidden
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $proc = [Diagnostics.Process]::Start($start)
    try {
        $stdout = $proc.StandardOutput.ReadToEndAsync()
        $stderr = $proc.StandardError.ReadToEndAsync()
        $proc.WaitForExit()
        if ($proc.ExitCode -or $stderr.Result) { throw "Dashboard --check failed. $($stderr.Result)" }
        $lines = $stdout.Result.TrimEnd() -split '\r?\n'
        $expected = @("$runtime\vodka.exe", ('run "' + $game + '" --execute'), $runtime, "$local\larp\data",
            [IO.Path]::GetDirectoryName($game), 'E-Moto / use included story models with Vice Visor 0.4.4 or later',
            'Verified stable 0.4.4')
        if (($lines -join '|') -ne ($expected -join '|')) { throw "Unexpected dashboard plan. $($stdout.Result)" }
    } finally { $proc.Dispose() }
    if ([IO.Directory]::GetFileSystemEntries($local).Length -ne 1 -or (Get-BikeTree $profileDir) -cne $before) {
        throw 'Unexpected profile or data writes during dashboard checks.'
    }
    Write-Host '[PASS] Dashboard --check selected the private runner, game, story data and bundled models. Verified stable 0.4.4.'
} finally {
    $env:LOCALAPPDATA = $real
    $env:TEMP = $oldTemp
    $env:TMP = $oldTmp
    $target = Get-Item -LiteralPath $sandbox -Force
    if ($target.FullName -ne [IO.Path]::GetFullPath($sandbox) -or $target.Parent.FullName -ne $parent -or
        $target.Name -cne $leaf -or ($target.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Unexpected test directory. Cleanup refused.'
    }
    Remove-Item -LiteralPath $target.FullName -Recurse -Force
    if ((Get-BikeLiveState $real) -cne $liveBefore -or (Get-BikeDigest $game) -ne $gameBefore -or
        (Get-BikeTree $setup) -cne $packageBefore) { throw 'Unexpected live profile, game or package change.' }
    Write-Host '[PASS] Disposable files removed. Game, extracted package and live profile markers unchanged.'
}
