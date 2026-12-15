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
    # Keep the public pack within the original release's Build::checked
    # nibble limits for paint, windows, glow, rims, wheels, power and lights.
    $limits = @(8,6,4,8,14,3,2,8)
    $public = @('garage-v1 Coast','sanchez 32100005','manchez 62200005','enduro 72300001')
    Check-Result (($expected -join $lf) -ceq ($public -join $lf)) '0.3.1 bike identities'
    foreach ($line in $expected[1..3]) {
        $code = [Convert]::ToUInt32($line.Split(' ')[1],16)
        for ($slot=0; $slot -lt $limits.Count; $slot++) {
            $choice = ($code -shr ($slot*4)) -band 15
            Check-Result ($choice -le $limits[$slot]) "stable slot $slot on $line"
        }
    }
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
    $g = "$root\advanced"
    [void][IO.Directory]::CreateDirectory($g)
    $preview = @('sanchez 32400005','manchez 62200005','enduro 7e500001')
    $original = (@('garage-v1 Coast','elegy 62307121')+$preview+'') -join $lf
    [IO.File]::WriteAllText("$g\garage.txt",$original)
    [IO.File]::WriteAllLines("$g\emoto-v1.receipt",[string[]]$preview)
    Check-Result ((Update-EmotoGarage $g Status -WarningAction SilentlyContinue) -like '3/3*') 'recognize preview'
    Update-EmotoGarage $g Install -WarningAction SilentlyContinue | Out-Null
    Check-Result ([IO.File]::ReadAllText("$g\garage.txt") -ceq $original) 'no duplicate preview bikes'
    Update-EmotoGarage $g Remove | Out-Null
    Check-Result ([IO.File]::ReadAllText("$g\garage.txt") -ceq ('garage-v1 Coast'+$lf+'elegy 62307121'+$lf)) 'old receipt removal'
    Update-EmotoGarage $g Install | Out-Null
    Check-Result (([IO.File]::ReadAllLines("$g\garage.txt")[2..4] -join $lf) -ceq ($expected[1..3] -join $lf)) 'switch to stable'
    $g = "$root\mixed"
    [void][IO.Directory]::CreateDirectory($g)
    $mixed = (@('garage-v1 Coast',$preview[0],'manchez 62200004','') -join $lf)
    [IO.File]::WriteAllText("$g\garage.txt",$mixed)
    # The preview Sanchez was manually installed. The installer added the
    # other bikes, then the rider edited Manchez and deleted Enduro.
    [IO.File]::WriteAllLines("$g\emoto-v1.receipt",[string[]]$preview[1..2])
    Update-EmotoGarage $g Install -WarningAction SilentlyContinue | Out-Null
    Check-Result (([IO.File]::ReadAllLines("$g\emoto-v1.receipt") -join $lf) -ceq ($expected[2..3] -join $lf)) 'retire stale receipt'
    Check-Result ([IO.File]::ReadAllLines("$g\garage.txt").Length -eq 5) 'one bike per stock preset'
    Update-EmotoGarage $g Remove | Out-Null
    Check-Result ([IO.File]::ReadAllText("$g\garage.txt") -ceq $mixed) 'keep manual preview and edited bike'
    Write-Output "$cases isolated tests passed"
} finally {
    $real = (Resolve-Path -LiteralPath $root).Path
    if ((Split-Path $real -Parent) -eq [IO.Path]::GetTempPath().TrimEnd('\','/') -and (Split-Path $real -Leaf) -match '^emoto-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $real -Recurse -Force
    }
}
