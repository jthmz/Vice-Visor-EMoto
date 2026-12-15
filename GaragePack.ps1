# Only the three reviewed v1 preset lines can be added. Preserve all other rows.
function Update-EmotoGarage {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$Folder,
        [Parameter(Mandatory)][ValidateSet('Status','Install','Remove')][string]$Action
    )
    $ErrorActionPreference = 'Stop'
    $Folder = [IO.Path]::GetFullPath($Folder)
    $garage = Join-Path $Folder 'garage.txt'
    $receipt = Join-Path $Folder 'emoto-v1.receipt'
    # 0.3.1 supports only Normal / Sport / Quick. An unrecognized tune or
    # kit makes that reader reject the entire Garage. Never emit preview bits.
    $pack = @('sanchez 32100005','manchez 62200005','enduro 72300001')
    # The original local preview used the same receipt format. Recognize its
    # exact rows as alternatives while keeping ownership strictly per line.
    $alternates = @{
        'sanchez 32100005' = 'sanchez 32400005'
        'enduro 72300001' = 'enduro 7e500001'
    }
    $known = $pack + @($alternates.Values)
    $base = 'garage-v1 Coast'
    $lf = [string][char]10
    $utf = [Text.UTF8Encoding]::new($false,$true)
    $presetFile = Join-Path $PSScriptRoot 'presets\garage.txt'
    if (([IO.File]::ReadAllLines($presetFile,$utf) -join $lf) -cne ((@($base)+$pack) -join $lf)) {
        throw 'Preset validation failed. Extract a fresh copy.'
    }
    foreach ($target in @($Folder,$garage,$receipt)) {
        if ((Test-Path -LiteralPath $target) -and ((Get-Item -Force -LiteralPath $target).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw 'Select an ordinary local Garage folder without linked files.'
        }
    }
    $exists = [IO.File]::Exists($garage)
    if ($exists -and (Get-Item -LiteralPath $garage).Length -gt 16384) { throw 'Garage exceeds the reader limit.' }
    $old = if ($exists) { [IO.File]::ReadAllText($garage,$utf) } else { $base+$lf }
    $lines = @($old.Replace(([string][char]13+$lf),$lf).Split([char]10))
    if ($lines.Count -gt 1 -and $lines[-1] -eq '') { $lines = @($lines[0..($lines.Count-2)]) }
    if ($lines.Count -gt 33 -or $lines[0] -cnotmatch '^garage-v1 (Coast|Sunset|Lagoon|Midnight|Carbon|Ocean Drive|Contrast)$') {
        throw 'Unknown or oversized Garage. No changes.'
    }
    $rows = @($lines | Select-Object -Skip 1)
    foreach ($row in $rows) {
        if ($row -cnotmatch '^[a-z0-9_]+ [a-fA-F0-9]{8}$') { throw 'Unrecognized Garage row. No changes.' }
    }
    $present = @($pack | Where-Object {
        ($rows -contains $_) -or ($alternates.ContainsKey($_) -and ($rows -contains $alternates[$_]))
    })
    $advanced = @($alternates.Values | Where-Object { $rows -contains $_ })
    if ($advanced.Count -and $Action -ne 'Remove') {
        Write-Warning 'Vice Visor 0.4.0 and later can keep the earlier Smooth and NOS Burst bikes. If returning to 0.3.1, back up the Garage and remove unsupported builds first. See README.md.'
    }
    if ($Action -eq 'Status') {
        return "$($present.Count)/3 E-Moto presets found. $($rows.Count)/32 Garage spaces used."
    }
    $owned = @()
    if ([IO.File]::Exists($receipt)) {
        if ((Get-Item -LiteralPath $receipt).Length -gt 256) { throw 'Unexpected E-Moto receipt.' }
        $owned = @([IO.File]::ReadAllLines($receipt,$utf))
        if ($owned.Count -lt 1 -or $owned.Count -gt 3) { throw 'Unexpected E-Moto receipt.' }
        foreach ($item in $owned) {
            if ($known -cnotcontains $item) { throw 'Unrecognized E-Moto receipt.' }
        }
    }
    if ($Action -eq 'Install') {
        $add = @($pack | Where-Object { $present -notcontains $_ })
        if (!$add.Count) { return 'All three builds are already in this Garage.' }
        if ($rows.Count+$add.Count -gt 32) { throw "Free $($add.Count) spaces in the Garage before installing. No changes." }
        # A preview row may have been removed or edited by its owner. Do
        # not keep a stale claim or adopt a manually imported replacement.
        $owned = @($owned | Where-Object { $rows -ccontains $_ })
        $rows += $add
        $owned = @(($owned+$add) | Select-Object -Unique)
    } else {
        if (!$owned.Count) { return 'No installer receipt. Manual builds can be removed from F10 individually.' }
        foreach ($item in $owned) {
            $match = @($rows | Where-Object { $_ -ceq $item })
            if ($match.Count -gt 1) { throw "Duplicate $item rows. Resolve these in the Garage first." }
            $rows = @($rows | Where-Object { $_ -cne $item })
        }
        if (!$exists) { return 'Garage missing. No changes.' }
    }
    $out = ((@($lines[0])+$rows) -join $lf)+$lf
    if ($old.Contains([char]13)) { $out = $out.Replace($lf,([string][char]13+$lf)) }
    if ($utf.GetByteCount($out) -gt 16384) { throw 'Garage would exceed its size limit.' }
    [void][IO.Directory]::CreateDirectory($Folder)
    $id = [guid]::NewGuid().ToString('N')
    $staged = "$garage.$id.tmp"
    $proof = "$receipt.$id.tmp"
    $backup = "$garage.$id.bak"
    try {
        [IO.File]::WriteAllText($staged,$out,$utf)
        if ($Action -eq 'Install') { [IO.File]::WriteAllLines($proof,[string[]]$owned,$utf) }
        if ($exists) {
            if ([IO.File]::ReadAllText($garage,$utf) -cne $old) { throw 'Garage changed. Try again.' }
            [IO.File]::Replace($staged,$garage,$backup)
            Write-Output "Original Garage saved at $backup"
        } else {
            [IO.File]::Move($staged,$garage)
        }
        try {
            if ($Action -eq 'Remove') { [IO.File]::Move($receipt,"$receipt.$id.bak") }
            elseif ([IO.File]::Exists($receipt)) { [IO.File]::Replace($proof,$receipt,"$receipt.$id.bak") }
            else { [IO.File]::Move($proof,$receipt) }
        } catch {
            if ([IO.File]::ReadAllText($garage,$utf) -ceq $out) {
                if ($exists) { [IO.File]::Replace($backup,$garage,"$garage.$id.failed") }
                else { [IO.File]::Move($garage,"$garage.$id.failed") }
            }
            throw
        }
    } finally {
        foreach ($file in @($staged,$proof)) { if ([IO.File]::Exists($file)) { [IO.File]::Delete($file) } }
    }
    if ($Action -eq 'Install') { return "Added $($add.Count) builds. Press F10, then G. Look for the numbered Garage rows." }
    return 'Removed unchanged E-Moto builds. Edited bikes and other saves remain in your Garage.'
}
