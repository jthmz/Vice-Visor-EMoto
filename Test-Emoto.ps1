# Exercises only temporary profiles. Does not launch the game or touch user data.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\GaragePack.ps1"
$root = Join-Path ([IO.Path]::GetTempPath()) ("emoto-"+[guid]::NewGuid().ToString('N'))
$expected = [IO.File]::ReadAllLines("$PSScriptRoot\presets\garage.txt")
$lf = [string][char]10
$cases = 0
function Check-Result($ok, $why) {
    if (!$ok) { throw "Failed $why" }
    $script:cases++
}
function Check-Refusal([string]$name,[string]$data) {
    $dir = Join-Path $root $name
    [void][IO.Directory]::CreateDirectory($dir)
    [IO.File]::WriteAllText("$dir\garage.txt",$data)
    $blocked=$false
    try { Update-EmotoGarage $dir Install | Out-Null } catch { $blocked=$true }
    Check-Result ($blocked -and [IO.File]::ReadAllText("$dir\garage.txt") -ceq $data) $name
}
try {
    $g = "$root\empty"
    Update-EmotoGarage $g Status | Out-Null
    Check-Result (!(Test-Path $g)) 'read only status'
    Update-EmotoGarage $g Install | Out-Null
    $snapshot = [IO.File]::ReadAllText("$g\garage.txt")
    Check-Result ($snapshot -ceq (($expected -join $lf)+$lf)) 'clean install'
    Update-EmotoGarage $g Install | Out-Null
    Check-Result ([IO.File]::ReadAllText("$g\garage.txt") -ceq $snapshot) 'idempotent'
    [IO.File]::WriteAllText("$g\garage.txt",$snapshot.Replace("62200005","62200004"))
    Update-EmotoGarage $g Remove | Out-Null
    Check-Result ([IO.File]::ReadAllText("$g\garage.txt") -ceq ('garage-v1 Coast'+$lf+'manchez 62200004'+$lf)) 'keep edited build'
    Check-Result (@(Get-ChildItem $g -Filter 'garage.txt.*.bak').Count -eq 1) 'garage backup'
    $g = "$root\merge"
    [void][IO.Directory]::CreateDirectory($g)
    $crlf = [string][char]13+$lf
    $prior = (@('garage-v1 Ocean Drive','elegy 9a307121',$expected[2],'') -join $crlf)
    [IO.File]::WriteAllText("$g\garage.txt",$prior)
    Update-EmotoGarage $g Install | Out-Null
    Check-Result ([IO.File]::ReadAllLines("$g\garage.txt").Length -eq 5) 'skip preexisting row'
    Update-EmotoGarage $g Remove | Out-Null
    Check-Result ([IO.File]::ReadAllText("$g\garage.txt") -ceq $prior) 'preserve theme, CRLF and original bikes'
    Update-EmotoGarage $g Remove | Out-Null
    Check-Result ([IO.File]::ReadAllText("$g\garage.txt") -ceq $prior) 'second remove'
    Check-Refusal 'capacity' ('garage-v1 Coast'+$lf+('elegy 9a307121'+$lf)*30)
    Check-Refusal 'wrong-version' ('garage-v2 Coast'+$lf)
    Check-Refusal 'invalid' ('garage-v1 Coast'+$lf+'bad row')
    Check-Refusal 'oversize' ('a'*16385)
    $g = "$root\duplicate"
    Update-EmotoGarage $g Install | Out-Null
    [IO.File]::AppendAllText("$g\garage.txt",$expected[1]+$lf)
    $blocked=$false
    try { Update-EmotoGarage $g Remove | Out-Null } catch { $blocked=$true }
    Check-Result ($blocked -and [IO.File]::ReadAllLines("$g\garage.txt").Length -eq 5) 'ambiguous removal'
    Write-Output "$cases isolated tests passed"
} finally {
    $real = (Resolve-Path -LiteralPath $root).Path
    if ((Split-Path $real -Parent) -eq [IO.Path]::GetTempPath().TrimEnd('\','/') -and (Split-Path $real -Leaf) -match '^emoto-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $real -Recurse -Force
    }
}
