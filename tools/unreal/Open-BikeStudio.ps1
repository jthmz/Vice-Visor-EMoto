#requires -Version 5.1
[CmdletBinding()]
param(
    [string]$Engine = "$env:ProgramFiles\Epic Games\UE_5.9",
    [switch]$NewTake,
    [switch]$CheckOnly
)
$ErrorActionPreference = 'Stop'
$project = Join-Path $PSScriptRoot 'ViceBikeStudio.uproject'
$build = Join-Path $PSScriptRoot 'Content\Python\build_bike_stage.py'
$private = Join-Path $PSScriptRoot 'Private'
$manifest = Join-Path $private 'models.json'
if (!(Test-Path -LiteralPath $manifest -PathType Leaf)) {
    throw 'Run stage.py first. Open the new project outside the E-Moto checkout.'
}
$models = Get-Content -Raw -LiteralPath $manifest | ConvertFrom-Json
foreach ($name in 'Light_Bee_X','Ultra_Bee') {
    $inputFile = Join-Path $private "$name.glb"
    if ((Get-FileHash -LiteralPath $inputFile -Algorithm SHA256).Hash -ne $models.$name.sha256) {
        throw "The staged $name mesh changed. Prepare a new studio folder."
    }
    Write-Output "$name ready ($($models.$name.triangles) triangles)"
}
function Get-CompletedTake {
    $reports = Get-ChildItem -LiteralPath $private -File -Filter 'Take_*.json' |
        Where-Object { $_.BaseName -match '^Take_\d{3,4}$' } |
        Sort-Object { [int]$_.BaseName.Substring(5) } -Descending
    foreach ($file in $reports) {
        $take = $file.BaseName
        $map = Join-Path $PSScriptRoot "Content\BeeStudio\$take\TwinFloor.umap"
        if (!(Test-Path -LiteralPath $map -PathType Leaf)) { continue }
        $report = Get-Content -LiteralPath $file.FullName -Raw | ConvertFrom-Json
        if ($report.level -eq "/Game/BeeStudio/$take/TwinFloor" -and
            $report.bikes.Light_Bee_X.usable_material_slots -gt 0 -and
            $report.bikes.Ultra_Bee.usable_material_slots -gt 0) {
            return $report.level
        }
    }
}
$level = Get-CompletedTake
if ($CheckOnly) {
    if ($level) { Write-Output "Verified review map $level" }
    else { Write-Output 'Models verified. First editor import is pending.' }
    return
}
$bin = Join-Path $Engine 'Engine\Binaries\Win64'
$editor = Join-Path $bin 'UnrealEditor.exe'
$command = Join-Path $bin 'UnrealEditor-Cmd.exe'
foreach ($file in $editor,$command,$project,$build) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing $file. Check the editor install folder and the staged project." }
}
if (Get-Process -Name vodka,larp -ErrorAction SilentlyContinue) {
    throw 'Close the running game before loading the studio and compiling shaders.'
}
if (!$level -or $NewTake) {
    if (Get-Process -Name UnrealEditor,UnrealEditor-Cmd -ErrorAction SilentlyContinue) {
        throw 'Please close the editor before importing the pair.'
    }
    Write-Output 'Building a new studio map. The first shader compile may take several minutes.'
    # UE parses backslash escapes in the Python argument. A dated Windows
    # directory such as \2026 can otherwise turn into an octal character.
    $scriptPath = $build.Replace('\', '/')
    $options = @(('"' + $project + '"'), ('-ExecutePythonScript="' + $scriptPath + '"'),
                 '-RenderOffscreen', '-nosplash', '-unattended', '-nop4')
    $job = Start-Process -FilePath $command -ArgumentList $options -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -Wait -PassThru
    if ($job.ExitCode) { throw "Unreal import failed ($($job.ExitCode)). See Saved\Logs." }
    $after = Get-CompletedTake
    if (!$after -or $after -eq $level) { throw 'No verified map was created. See Saved\Logs.' }
    $level = $after
}
Write-Output "Opening $level"
Start-Process -FilePath $editor -ArgumentList @(('"' + $project + '"'), $level, '-nop4') -WorkingDirectory $PSScriptRoot
