#Requires -Version 5.1
<#
.SYNOPSIS
Test a freshly packaged E-Moto setup ZIP without starting the game.
.DESCRIPTION
Preflight and reject a damaged shader in an isolated Windows PowerShell
process. Add -VerifyDownloads to install the pinned public dependencies,
runner and plugin into a disposable profile and verify Play preflight.
Use the same E-Moto checkout that created the package.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateNotNullOrEmpty()][string]$PackagePath,
    [Parameter(Mandatory)][ValidateNotNullOrEmpty()][string]$GameExe,
    [switch]$VerifyDownloads
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zipPath = (Get-Item -LiteralPath $PackagePath).FullName
$gamePath = (Get-Item -LiteralPath $GameExe).FullName
$gameHash = (Get-FileHash -LiteralPath $gamePath -Algorithm SHA256).Hash
$zipHash = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash
$realProfile = Join-Path $env:LOCALAPPDATA 'ViceVisor-EMoto'
$profileExisted = Test-Path -LiteralPath $realProfile
if (Test-Path -LiteralPath "$zipPath.sha256") {
    if ([IO.File]::ReadAllText("$zipPath.sha256").TrimEnd() -ne "$zipHash  $([IO.Path]::GetFileName($zipPath))") {
        throw 'Package checksum or name differs from its SHA-256 file.'
    }
}

# Only this child receives a temporary LOCALAPPDATA. Keep all Play calls in
# check mode so no downloaded native code runs during the integration test.
$worker = {
    $ErrorActionPreference = 'Stop'
    $tools = $env:BIKE_TEST_TOOLS
    $game = $env:BIKE_TEST_GAME
    $installer = "$tools\Install-StandaloneBikes.ps1"
    $base = $env:LOCALAPPDATA
    $profileDir = "$base\ViceVisor-EMoto"
    $runtime = "$profileDir\runtime"
    $before = @(& $installer -Fresh -GameExe $game -Check -PassThru)
    if ($before.Count -ne 1 -or !$before[0].Fresh -or $before[0].Installed -ne $false -or
        $before[0].GameExe -ne $game -or $before[0].SourceDirectory -ne $tools -or
        $before[0].ProfileDirectory -ne $profileDir -or (Test-Path -LiteralPath $profileDir)) {
        throw 'Fresh preflight did not return the expected isolated, uninstalled profile.'
    }
    Write-Host '[PASS] Clean setup preflight left the test profile uninstalled.'
    if ($env:BIKE_TEST_DOWNLOADS -eq 'True') {
        # Same PowerShell API and parameters used by the setup wizard.
        $ps = [PowerShell]::Create()
        try {
            $null = $ps.AddCommand($installer).AddParameter('GameExe', $before[0].GameExe).AddParameter('Fresh', $true)
            $job = $ps.BeginInvoke()
            $null = $ps.EndInvoke($job)
            if ($ps.HadErrors) { throw ($ps.Streams.Error -join [Environment]::NewLine) }
        } finally {
            foreach ($message in $ps.Streams.Information) { Write-Host $message.MessageData }
            $ps.Dispose()
        }
        $after = @(& $installer -Play -Check -PassThru)
        if ($after.Count -ne 1 -or $after[0].Installed -ne $true -or $after[0].GameExe -ne $game -or
            $after[0].SourceDirectory -ne $runtime -or $after[0].ProfileDirectory -ne $profileDir -or
            @(Get-ChildItem -LiteralPath $base -Filter 'ViceVisor-EMoto.stage-*' -Force).Count) {
            throw 'Play preflight did not find exactly the expected complete installation.'
        }
        $manifest = [IO.File]::ReadAllLines("$tools\Bike-Shaders.sha256")
        if ($manifest.Length -ne 196) { throw 'Expected 196 shader manifest entries.' }
        foreach ($line in $manifest) {
            $hash, $name = $line -split '  ', 2
            if ((Get-FileHash -LiteralPath "$runtime\shader-replace\$name" -Algorithm SHA256).Hash -ne $hash) {
                throw "Installed shader mismatch. Check $name"
            }
        }
        foreach ($dir in 'data', 'cache') {
            if ([IO.Directory]::GetFileSystemEntries("$profileDir\$dir").Length) {
                throw "Unexpected writes to test $dir before play."
            }
        }
        Write-Host '[PASS] Verified downloads, clean install, all 196 installed shaders and Play preflight.'
    }

    # A second empty profile ensures this fails on the modified shader, never
    # because an existing installation blocks a second setup attempt.
    $env:LOCALAPPDATA = "$base\negative"
    [void][IO.Directory]::CreateDirectory($env:LOCALAPPDATA)
    $name = 'nvidia-od\191ecaed66eea3b1.compute.dxil'
    $path = "$tools\shader-replace\$name"
    $data = [IO.File]::ReadAllBytes($path)
    $data[-1] = $data[-1] -bxor 1
    [IO.File]::WriteAllBytes($path, $data)
    try {
        & $installer -Fresh -GameExe $game -Check -PassThru
        throw 'The installer accepted a corrupted shader.'
    } catch {
        if ($_.Exception.Message -ne "Damaged or missing setup file. Check shader-replace\$name") { throw }
    }
    if (Test-Path -LiteralPath "$env:LOCALAPPDATA\ViceVisor-EMoto") { throw 'Damaged package created an installation.' }
    Write-Host '[PASS] Clean setup rejected the corrupted NVIDIA shader by hash.'
}

$temp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
$leaf = 'VV Bike Test ' + [Guid]::NewGuid().ToString('N')
$sandbox = [IO.Path]::Combine($temp, $leaf)
$extract = "$sandbox\Setup"
$local = "$sandbox\Local"
[void](New-Item -ItemType Directory -Path $sandbox -ErrorAction Stop)
try {
    [void][IO.Directory]::CreateDirectory($local)
    $zip = [IO.Compression.ZipFile]::OpenRead($zipPath)
    try {
        $dashboard = $null -ne $zip.GetEntry('Play Vice Visor.cmd')
        $expectedCount = if ($dashboard) { 451 } else { 412 }
        if ($zip.Entries.Count -ne $expectedCount) { throw "Expected exactly $expectedCount setup ZIP entries." }
        foreach ($entry in $zip.Entries) {
            if ($entry.FullName -cnotmatch '\A[A-Za-z0-9_ -]+(?:[./][A-Za-z0-9_ -]+)*\z' -or $entry.Length -gt 16MB) {
                throw "Unexpected ZIP member. Check $($entry.FullName)"
            }
        }
        [IO.Compression.ZipFileExtensions]::ExtractToDirectory($zip, $extract)
    } finally { $zip.Dispose() }
    # Do not execute a script from a package unless the local reviewed copy matches.
    foreach ($name in 'Install-StandaloneBikes.ps1', 'Save-BikePrerequisites.ps1', 'Bike-Setup.ps1') {
        $expected = (Get-FileHash -LiteralPath "$PSScriptRoot\tools\$name" -Algorithm SHA256).Hash
        if ((Get-FileHash -LiteralPath "$extract\tools\$name" -Algorithm SHA256).Hash -ne $expected) {
            throw "ZIP script differs from the local checkout. Check $name"
        }
    }
    $testScript = "$sandbox\Test-BikeWorker.ps1"
    [IO.File]::WriteAllText($testScript, $worker.ToString())
    $start = [Diagnostics.ProcessStartInfo]::new()
    $start.FileName = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
    $start.Arguments = '-NoLogo -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "' + $testScript + '"'
    $start.UseShellExecute = $false
    $start.WorkingDirectory = $sandbox
    $start.EnvironmentVariables['LOCALAPPDATA'] = $local
    $start.EnvironmentVariables['BIKE_TEST_TOOLS'] = "$extract\tools"
    $start.EnvironmentVariables['BIKE_TEST_GAME'] = $gamePath
    $start.EnvironmentVariables['BIKE_TEST_DOWNLOADS'] = $VerifyDownloads.IsPresent.ToString()
    $child = [Diagnostics.Process]::Start($start)
    try {
        $child.WaitForExit()
        if ($child.ExitCode) { throw "Bike setup integration test exited with code $($child.ExitCode)." }
    } finally { $child.Dispose() }
    if ((Get-FileHash -LiteralPath $gamePath -Algorithm SHA256).Hash -ne $gameHash) {
        throw 'Original game executable changed during testing.'
    }
    if ((Test-Path -LiteralPath $realProfile) -ne $profileExisted) {
        throw 'The original E-Moto profile was created or removed during testing.'
    }
} finally {
    $target = Get-Item -LiteralPath $sandbox -Force
    if ($target.FullName -ne [IO.Path]::GetFullPath($sandbox) -or $target.Parent.FullName -ne $temp -or
        $target.Name -cne $leaf -or ($target.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Unexpected sandbox path. Cleanup refused.'
    }
    Remove-Item -LiteralPath $target.FullName -Recurse -Force
}
Write-Host "[PASS] Original game executable unchanged. Removed disposable setup and profile. ZIP SHA-256 $zipHash"
