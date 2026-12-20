#requires -Version 5.1
# No downloads, installs, writes or game launches. Add -LocalPreflight to
# exercise the installed profile (if present) or a real first-time setup.
param([switch]$LocalPreflight)
$ErrorActionPreference = 'Stop'
$installer = Join-Path $PSScriptRoot 'tools\Install-StandaloneBikes.ps1'
$cases = 0
function Assert-Result($ok,[string]$label) {
    if (!$ok) { throw "Failed: $label" }
    $script:cases++
}

# Exercise only the selector, with fake whole-folder validation. No game
# files, ViceHook, third-party DLLs or administrator privileges needed.
& {
    $errors = $null
    $ast = [Management.Automation.Language.Parser]::ParseFile($installer,[ref]$null,[ref]$errors)
    Assert-Result (!$errors) 'installer parses'
    $selector = $ast.Find({
        param($node)
        $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Select-BikeRuntime'
    },$true)
    $select = $selector.Body.GetScriptBlock()
    $base = 'C:\fixtures'
    $profileDir = "$base\ViceVisor-EMoto"
    $game = 'D:\story\game_scarlett_master.exe'
    $americas = "$base\AmericasLauncher\sources\vodka\target\release"
    $visor = "$base\ViceVisor\runtime"
    $checks = [Collections.Generic.List[string]]::new()
    function Get-LocalPath([string]$path) { return $path }
    function Get-SupportFiles([string]$root) {
        $checks.Add($root)
        if ($root -notin $compatible) { throw "Incompatible shader set in $root" }
        return @{ 'mods\ViceHook.dll'=$root; 'SDL3.dll'=$root }
    }

    $compatible = @($americas,$visor)
    $picked = & $select $base $profileDir $game 6>$null
    Assert-Result ($picked.SourceDirectory -eq $americas -and $checks.Count -eq 1) 'prefer compatible Americas'
    $checks.Clear()
    $compatible = @($visor)
    $picked = & $select $base $profileDir $game 6>$null
    Assert-Result (($checks -join '|') -eq "$americas|$visor") 'validate in order'
    Assert-Result ($picked.SourceDirectory -eq $visor -and $picked.Files.Count -eq 2 -and
        !($picked.Files.Values -ne $visor)) 'whole fallback runtime'
    $checks.Clear()
    $failure = ''
    try { & $select $base $profileDir $game $americas 6>$null } catch { $failure = $_.Exception.Message }
    Assert-Result ($failure -eq "Incompatible shader set in $americas" -and $checks.Count -eq 1) 'explicit path never falls back'
    $checks.Clear()
    $compatible = @()
    $failure = ''
    try { & $select $base $profileDir $game 6>$null } catch { $failure = $_.Exception.Message }
    Assert-Result ($failure.Contains($americas) -and $failure.Contains($visor)) 'report both failed candidates'
    $checks.Clear()
    $failure = ''
    try { & $select $base $profileDir $game $base 6>$null } catch { $failure = $_.Exception.Message }
    Assert-Result ($failure -like '*outside the game*' -and $checks.Count -eq 0) 'preserve profile isolation'
}

if ($LocalPreflight) {
    $expected = Join-Path $env:LOCALAPPDATA 'ViceVisor-EMoto'
    $installed = [IO.Directory]::Exists($expected)
    $result = @(& $installer -Play:$installed -Check -PassThru 6>$null)
    Assert-Result ($result.Count -eq 1 -and $result[0] -is [pscustomobject]) 'one object'
    $info = $result[0]
    Assert-Result ($info.ProfileDirectory -eq $expected -and $info.Installed -is [bool] -and
        $info.Installed -eq $installed) 'profile and installed flag'
    Assert-Result ([IO.File]::Exists($info.GameExe) -and [IO.Directory]::Exists($info.SourceDirectory)) 'real paths'
    if ($installed) {
        Assert-Result ($info.SourceDirectory -eq "$expected\runtime") 'Play checks isolated runtime'
    } else {
        $manual = @(& $installer -Check -PassThru -GameExe $info.GameExe -SourceDirectory $info.SourceDirectory 6>$null)
        Assert-Result ($manual.Count -eq 1 -and $manual[0].SourceDirectory -eq $info.SourceDirectory) 'explicit source and game'
        $plain = @(& $installer -Check -GameExe $info.GameExe 6>$null)
        Assert-Result ($plain.Count -eq 0) 'original check output preserved'
        Assert-Result (![IO.Directory]::Exists($expected)) 'no install during checks'
    }
}
Write-Host "$cases standalone E-Moto checks passed."
