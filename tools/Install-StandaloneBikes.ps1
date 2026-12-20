#requires -Version 5.1
# Standalone E-Moto. Uses the signed Vice Visor 0.4.4 game pair, without the desktop dashboard.
# -Check inspects prerequisites only. Add -PassThru for a single preflight result.
# -PackageDirectory selects strictly offline installation.
# -Fresh uses packaged shaders and retrieves pinned prerequisites on install only.
[CmdletBinding(DefaultParameterSetName='Install')]
param(
    [Parameter(ParameterSetName='Install')][ValidateNotNullOrEmpty()][string]$SourceDirectory,
    [Parameter(ParameterSetName='Install')][ValidateNotNullOrEmpty()][string]$PackageDirectory,
    [Parameter(ParameterSetName='Install')][ValidateNotNullOrEmpty()][string]$GameExe,
    [Parameter(ParameterSetName='Install')][switch]$Fresh,
    [Parameter(ParameterSetName='Install')][switch]$Dashboard,
    [Parameter(ParameterSetName='Play',Mandatory)][switch]$Play,
    [switch]$Check,
    [switch]$PassThru
)
$ErrorActionPreference = 'Stop'
if ($PassThru -and !$Check) { throw '-PassThru requires -Check.' }
if ($Dashboard) { $Fresh = $true }
if ($Fresh -and ($PackageDirectory -or $SourceDirectory)) {
    throw 'Clean setup downloads its own support files. Omit -SourceDirectory and -PackageDirectory or turn off -Fresh.'
}
if ([Environment]::OSVersion.Platform -ne 'Win32NT' -or ![Environment]::Is64BitOperatingSystem) {
    throw 'E-Moto needs 64-bit Windows.'
}

# Pinned release assets and the matching VODKA runtime catalog. Never follow a manifest to another release.
$release = 'https://github.com/jthmz/Vice-Visor/releases/download/vice-visor-v0.4.4'
$pair = @{
    'vodka.exe' = '8f21708d13605713d3015166d06d0e857cb0947fe6a52a2c501dd3b7e90fa804'
    'mods\ViceVisor.asi' = '1aa538ea03b93f3be38503c4c8087f6acc836ade1ee2004a6148bced6341e23b'
}
$notice = 'THIRD-PARTY-NOTICES.txt'
$noticeHash = 'e55e2bac1607cc8e5e13ec87714823a85aba33c1b73a914091faf79b90565644'
$sizes = @{'vodka.exe'=39432192; 'mods\ViceVisor.asi'=283648; 'THIRD-PARTY-NOTICES.txt'=1804430}
$catalog = @{
    'mods\ViceHook.dll' = '09A195F4CA558CF93AC284F2EFB161A5BD6958C11A4FDE89C2E689F049151541'
    'D3D12\D3D12Core.dll' = '70A6D47D335B4A15180544C01A35B84474522A369DC582D85FE057313A3AEAA0'
    'D3D12\LICENSE.txt' = 'C30B054818F141F016901BBB6260069BED3BDB0EE30BBAD52F389258EC1A50AF'
    'D3D12\LICENSE-CODE.txt' = '903DF5512F7D02609FED0C780A9B704F5A3EEB6E4D84EBE42A29845C81899A3C'
    'SDL3.dll' = '66844F10251CC1C10619ED5D8E4E3224F564900EE6D69BA87D63DE782ADDAE40'
    'sdl3-license.txt' = '1C040B8271B37E5076359F8FD54240E371114112924D2DF81EF87C7D6A1DFDFD'
    'dlss\nvngx_dlss.dll' = 'D00B5B0AB29C3CA101B70C3A5ECB3A01B7EF33766A3383A28A18623083E6123E'
    'dlss\LICENSE.txt' = 'D4216E39EBEF5F9B50A6712EBB37BEEB5379862A67733A9999C651F21592AAF0'
    'streamline\sl.interposer.dll' = 'B1D7395AEBD7B9722841D64DCF7433680020B6A8E421F851C16D5BA0C2182EDF'
    'streamline\sl.common.dll' = '38EEA3B4209AFC455636EA372B5933D65FCC13BECEC6C84D101DCFC4D8648F75'
    'streamline\sl.dlss_g.dll' = '3ED9538DF724993BEA8A050195A6A78B9C8C8A566D5B05ADE477AAB3C390E90F'
    'streamline\sl.reflex.dll' = '443577E869352436FF7EC8F4D9C90418D3E95368436CE219261E0F4F07A38122'
    'streamline\sl.pcl.dll' = '5698C38E722318681F215C9FE68E45B9BEDD51378ACC699D8EEE26E961E57770'
    'streamline\nvngx_dlssg.dll' = '8D59D49B36410DD6B62FEF2503A5871D347415BD85D943FA0848563A95DD50C7'
    'streamline\license.txt' = '7B6F23E7D6F3AD6292F9308D2B42CDC3D82AE4E9B2ABB55F230279D83BEDD43D'
    'streamline\3rd-party-licenses.md' = 'CB251639994465F31D2178C16ACEDF1FF4F9CEF1C370A09782ED36D4C86C1DCA'
    'streamline\nvngx_dlss.license.txt' = '3027F23CA5A46DD9CB8183FBD522983A86F64D7DAAC5982912BF9F214671F294'
    'streamline\reflex.license.txt' = 'EBF83C07FB3B2939908C3795D887AFDE3161C89A28BA391724EFC784CE1BDABE'
    'mfg\MFGUnlocker.dll' = 'AE31D1D40AD47C017E7A61C94B40EE828475EBC544BF4A84711C70B7FA46DB7C'
    'fsr\amd_fidelityfx_loader_dx12.dll' = 'E2191D3C0828BE45EB8AFFD4E3EC0378F2293ADC345B772A7170EDCF3B021ECB'
    'fsr\amd_fidelityfx_upscaler_dx12.dll' = 'AAD4FCCCCB29084A655F9A4F9F613BD22C8C03FB4A0F8840148CC6543B4CCACE'
    'fsr\amd_fidelityfx_framegeneration_dx12.dll' = 'E6843252F58B0341A0D80F6A20BC0D840643EE95BC48C22CAC08745344577BB6'
    'fsr\LICENSE.md' = '32357259B965D6A8001E9E508BA60EDA6034027C5923A7D226FFBAFF813C2BFB'
    'xess\libxess.dll' = '251659DD84A3E84DE67C886A4186E01F3ECA49B00641906FE38BB6B807E5D5B7'
    'xess\libxess_fg.dll' = 'EC5E0C65E075570C6EDE72618BB666D0BE0C2E10B2EA9762C0FE8CB8E375AB27'
    'xess\libxell.dll' = 'D2030DCD694FDA8F2EC7E044B13E6DB8F0B56D4BA9113A5EFAD334E3F3DED8C7'
    'xess\LICENSE.txt' = '784BE42C39A4A4D03CF85D88E15E59D75828FCA773CE45B8DBFFFBD7EAF208DF'
}

function Assert-PlainPath([string]$Path) {
    if ($Path -notmatch '^[A-Za-z]:\\[^:*?"<>|\r\n]*$' -or
        [IO.DriveInfo]::new($Path.Substring(0,3)).DriveType -eq 'Network') {
        throw "Choose a local drive path. Found $Path"
    }
    for ($p = $Path; $p; $p = [IO.Path]::GetDirectoryName($p)) {
        try { $attr = [IO.File]::GetAttributes($p) }
        catch [IO.FileNotFoundException] { continue }
        catch [IO.DirectoryNotFoundException] { continue }
        if ($attr -band [IO.FileAttributes]::ReparsePoint) { throw "Linked path rejected. Check $p" }
    }
}
function Get-LocalPath([string]$Path) {
    if ([string]::IsNullOrWhiteSpace($Path)) { throw 'Missing local folder or filename.' }
    $full = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path)
    Assert-PlainPath $full
    return $full
}
function Get-BikeDigest([string]$Path) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        $stream = [IO.File]::OpenRead($Path)
        try { return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','') }
        finally { $stream.Dispose() }
    } finally { $sha.Dispose() }
}
function Assert-BikeFile([string]$Path,[string]$Hash,[long]$Length=0) {
    Assert-PlainPath $Path
    $file = [IO.FileInfo]::new($Path)
    if (!$file.Exists) { throw "Required file missing. Check $Path" }
    if (($Length -and $file.Length -ne $Length) -or $file.Length -gt 192MB -or
        (Get-BikeDigest $Path) -ne $Hash) {
        throw "Unexpected size or SHA-256. Use the exact supported version of $Path"
    }
}
function Assert-OfflineTitle([string]$Path) {
    if ([IO.Path]::GetFileName($Path) -ne 'game_scarlett_master.exe' -or ![IO.File]::Exists($Path)) {
        throw 'Use -GameExe with the full location of your offline game_scarlett_master.exe.'
    }
    # Same PE timestamp and image size required by the story plugin.
    $reader = [IO.BinaryReader]::new([IO.File]::OpenRead($Path))
    try {
        $stream = $reader.BaseStream
        if ($reader.ReadUInt16() -ne 0x5A4D) { throw 'Invalid game header.' }
        $stream.Position = 60
        $pe = [long]$reader.ReadUInt32()
        if ($pe -lt 64 -or $pe+84 -gt $stream.Length) { throw 'Invalid game header.' }
        $stream.Position = $pe
        $ok = $reader.ReadUInt32() -eq 0x4550 -and $reader.ReadUInt16() -eq 0x8664
        $stream.Position = $pe+8
        $ok = $ok -and $reader.ReadUInt32() -eq 0x6AF783D4
        $stream.Position = $pe+80
        if (!$ok -or $reader.ReadUInt32() -ne 0x0B06D000) { throw 'Offline story build 1.0.2.1 is required.' }
    } finally { $reader.Dispose() }
}
function Get-SupportFiles([string]$Root,[switch]$ShadersOnly) {
    $files = @{}
    foreach ($name in $catalog.Keys) {
        if ($ShadersOnly) { break }
        $folder = $name.Split('\')[0]
        if ($folder -in 'dlss','streamline','fsr','xess','mfg' -and ![IO.Directory]::Exists("$Root\$folder")) { continue }
        Assert-BikeFile "$Root\$name" $catalog[$name]
        $files[$name] = $catalog[$name]
    }
    # Shader bytecode varies by toolchain. Import only named VODKA shader data
    # from the user's trusted build and verify every copy against its source.
    $main = [Collections.Generic.List[string]]::new()
    foreach ($dir in 'shader-replace','shader-replace\nvidia-od') {
        $path = "$Root\$dir"
        Assert-PlainPath $path
        if (![IO.Directory]::Exists($path)) { continue }
        foreach ($item in [IO.Directory]::EnumerateFiles($path)) {
            $leaf = [IO.Path]::GetFileName($item)
            if ($leaf -cnotmatch '\A[0-9a-f]{16}\.(compute|pixel|vertex|mesh)\.(dxil|views|interface|cbvs|srvs|tsrvs|tuavs)\z') { continue }
            Assert-PlainPath $item
            if ($dir -eq 'shader-replace') { $main.Add($leaf) }
            elseif ($leaf -cne '191ecaed66eea3b1.compute.dxil') { continue }
            $size = [IO.FileInfo]::new($item).Length
            if ($size -le 0 -or $size -gt 16MB -or $files.Count -ge 1024) { throw "Unexpected shader set at $path" }
            if ($leaf.EndsWith('.dxil')) {
                $reader = [IO.BinaryReader]::new([IO.File]::OpenRead($item))
                try { if ($reader.ReadUInt32() -ne 0x43425844) { throw "Bad shader container. Check $item" } }
                finally { $reader.Dispose() }
            }
            $files["$dir\$leaf"] = Get-BikeDigest $item
        }
    }
    # SHA-256 of the 195 sorted ASCII shader names, separated by LF, no final newline.
    $main.Sort([StringComparer]::Ordinal)
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $hash = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::ASCII.GetBytes(($main -join [char]10)))).Replace('-','') }
    finally { $sha.Dispose() }
    if ($hash -ne 'f202d8af838dc19cb010dd2df9850b5f6f5006484492524045f5992a259a45c4') {
        throw 'Incompatible shaders. Choose the matching Vice Visor 0.7.6 runtime or use clean setup.'
    }
    return $files
}
function Get-SetupShaders {
    $manifest = Get-LocalPath "$PSScriptRoot\Bike-Shaders.sha256"
    if (![IO.File]::Exists($manifest) -or ![IO.File]::Exists("$PSScriptRoot\Save-BikePrerequisites.ps1")) {
        throw 'Clean setup needs the E-Moto setup ZIP. Extract the entire package or select a compatible runtime folder.'
    }
    if ([IO.FileInfo]::new($manifest).Length -gt 64KB) { throw 'Invalid shader list.' }
    $files = Get-SupportFiles $PSScriptRoot -ShadersOnly
    $seen = @{}
    foreach ($line in [IO.File]::ReadAllLines($manifest)) {
        if ($line -cnotmatch '^([a-fA-F0-9]{64})  ((?:nvidia-od/)?[0-9a-f]{16}\.[a-z]+\.[a-z]+)$') {
            throw 'Invalid shader entry. Extract the original setup ZIP again.'
        }
        $key = 'shader-replace\' + $Matches[2].Replace('/','\')
        if ($seen.ContainsKey($key) -or $files[$key] -ne $Matches[1]) { throw "Damaged or missing setup file. Check $key" }
        $seen[$key] = $true
    }
    if ($files.Count -ne 196 -or $seen.Count -ne $files.Count) { throw 'Missing shader files. Extract the whole E-Moto setup ZIP.' }
    return $files
}
function Select-BikeRuntime {
    param([string]$Base,[string]$HomeDir,[string]$Game,[string]$SourceDirectory)
    # Accept one complete runtime. A matching ViceHook alone says nothing about
    # shader compatibility, especially after a new Americas Launcher build.
    $candidates = if ($SourceDirectory) { $SourceDirectory } else {
        "$Base\AmericasLauncher\sources\vodka\target\release"
        "$Base\ViceVisor\runtime"
    }
    $failures = @()
    foreach ($candidate in $candidates) {
        try {
            $source = Get-LocalPath $candidate
            foreach ($dir in $source,([IO.Path]::GetDirectoryName($Game))) {
                if ($HomeDir.StartsWith($dir.TrimEnd('\') + '\',[StringComparison]::OrdinalIgnoreCase)) {
                    throw 'The standalone folder must be outside the game and VODKA folders.'
                }
            }
            Write-Host "Checking VODKA support files and ViceHook 0.9.0 in $source"
            $files = Get-SupportFiles $source
            return [pscustomobject]@{ SourceDirectory=$source; Files=$files }
        } catch {
            if ($SourceDirectory) { throw }
            $failures += "$candidate - $($_.Exception.Message)"
            Write-Host "Skipping incompatible runtime. $($_.Exception.Message)"
        }
    }
    throw ("No compatible VODKA 0.7.6 runtime found. Use -SourceDirectory to choose another folder." +
        [Environment]::NewLine + ($failures -join [Environment]::NewLine))
}

$base = Get-LocalPath $env:LOCALAPPDATA
$profileName = if ($Dashboard) { 'ViceVisor' } else { 'ViceVisor-EMoto' }
$homeDir = Join-Path $base $profileName
$runtime = Join-Path $homeDir 'runtime'
$marker = 'story-0.4.4.txt'
Assert-PlainPath $homeDir
if ($Play) {
    foreach ($name in $marker,'runtime','data','cache','data\7952987A') { Assert-PlainPath "$homeDir\$name" }
    if (![IO.File]::Exists("$homeDir\$marker")) { throw 'Run Install-Bikes.cmd first.' }
    $game = Get-LocalPath ([IO.File]::ReadAllText("$homeDir\$marker"))
    Assert-OfflineTitle $game
    $files = Get-SupportFiles $runtime
    foreach ($name in $pair.Keys) { Assert-BikeFile "$runtime\$name" $pair[$name] $sizes[$name] }
    # Newly added mods or proxy DLLs would defeat the isolated profile.
    foreach ($folder in @('','mods','D3D12','dlss','streamline','fsr','xess','mfg')) {
        $dir = Join-Path $runtime $folder
        Assert-PlainPath $dir
        if (![IO.Directory]::Exists($dir)) { continue }
        foreach ($item in [IO.Directory]::EnumerateFileSystemEntries($dir)) {
            Assert-PlainPath $item
            $name = $item.Substring($runtime.Length+1)
            if ($name -match '\.(exe|asi|dll)$' -and !$pair.ContainsKey($name) -and !$files.ContainsKey($name)) {
                throw "Unexpected native file in E-Moto. Check $item"
            }
        }
    }
    Write-Host 'E-Moto 0.4.4 ready. On foot, open F10 > Spawn > E-Moto > Spawn parked > Ride this bike.'
    if ($Check) {
        if ($PassThru) {
            [pscustomobject]@{ GameExe=$game; SourceDirectory=$runtime; ProfileDirectory=$homeDir; Installed=$true }
        }
        return
    }
    if (Get-Process -Name vodka,larp,ViceVisor-Launch -ErrorAction SilentlyContinue) { throw 'Close VODKA and the dashboard before starting E-Moto.' }
    $info = [Diagnostics.ProcessStartInfo]::new("$runtime\vodka.exe", ('run "' + $game + '" --execute'))
    $info.UseShellExecute = $false
    $info.WorkingDirectory = $runtime
    $vars = $info.EnvironmentVariables
    foreach ($key in @($vars.Keys)) {
        if ($key -match '^(LARP_|VICE_VISOR_|VISE_|VODKA_)') { $vars.Remove($key) }
    }
    $vars['LARP_GAME_DIR'] = [IO.Path]::GetDirectoryName($game)
    $vars['LARP_DATA_DIR'] = "$homeDir\data"
    $vars['LARP_CACHE_DIR'] = "$homeDir\cache"
    $vars['LARP_MNK_BINDINGS'] = "$runtime\bindings.ini"
    $vars['VICE_VISOR_STORY_BIKES'] = '1'
    foreach ($dir in 'dlss','fsr') {
        if ([IO.Directory]::Exists("$runtime\$dir")) { $vars["LARP_$($dir.ToUpperInvariant())_PATH"] = "$runtime\$dir" }
    }
    $child = [Diagnostics.Process]::Start($info)
    try { $child.WaitForExit(); if ($child.ExitCode) { throw "VODKA exited with code $($child.ExitCode)." } }
    finally { $child.Dispose() }
    return
}

if ([IO.Directory]::Exists($homeDir) -or [IO.File]::Exists($homeDir)) {
    if ($Dashboard) { throw 'Vice Visor already has a folder. Use your existing dashboard. No files were replaced.' }
    throw "Existing folder left untouched. Use Play-Bikes.cmd -Check or back up and move $homeDir first."
}
if (!$GameExe) {
    $config = Get-LocalPath "$base\AmericasLauncher\config.json"
    if (![IO.File]::Exists($config)) { throw 'Choose game_scarlett_master.exe in your game folder or provide its path with -GameExe.' }
    $prefs = [IO.File]::ReadAllText($config) | ConvertFrom-Json
    $GameExe = $prefs.GameExe
    if (!$GameExe) { throw 'Choose the game in Americas Launcher or pass -GameExe.' }
    if (![IO.Path]::IsPathRooted($GameExe)) { $GameExe = Join-Path $prefs.GameFolder $GameExe }
}
$game = Get-LocalPath $GameExe
Assert-OfflineTitle $game
if ($Fresh) {
    $source = $PSScriptRoot
    $files = Get-SetupShaders
    if ($Dashboard) {
        & "$PSScriptRoot\New-BikeDashboard.ps1" -Stage $homeDir -GameExe $game -Check
    }
    $gameRoot = [IO.Path]::GetDirectoryName($game).TrimEnd('\') + '\'
    if ($homeDir.StartsWith($gameRoot,[StringComparison]::OrdinalIgnoreCase)) { throw 'The separate profile must be outside the game folder.' }
    Write-Host 'Clean setup will download ViceHook 0.9.0, Direct3D 12 and SDL3. No other launcher is required.'
} else {
    $selection = Select-BikeRuntime $base $homeDir $game $SourceDirectory
    $source = $selection.SourceDirectory
    $files = $selection.Files
}
$local = @{}
$assets = $pair.Clone()
if ($PackageDirectory) {
    $pack = Get-LocalPath $PackageDirectory
    if ([IO.File]::Exists("$pack\$notice")) { $assets[$notice] = $noticeHash }
    foreach ($name in $assets.Keys) {
        $candidate = Join-Path $pack ([IO.Path]::GetFileName($name))
        if (![IO.File]::Exists($candidate)) { $candidate = Join-Path $pack $name }
        Assert-BikeFile $candidate $assets[$name] $sizes[$name]
        $local[$name] = $candidate
    }
    Write-Host "Verified local release 0.4.4 in $pack"
} else {
    $assets[$notice] = $noticeHash
    Write-Host "Installation will fetch the pinned runner, plugin and notices from $release"
}
if ($Dashboard) { Write-Host "New dashboard in $homeDir with regular story saves and signed updates." }
else { Write-Host "New isolated install with separate saves and cache in $homeDir" }
if ($Check) {
    Write-Host 'Preflight passed. No files downloaded or installed.'
    if ($PassThru) {
        [pscustomobject]@{ GameExe=$game; SourceDirectory=$source; ProfileDirectory=$homeDir; Installed=$false; Fresh=[bool]$Fresh; Dashboard=[bool]$Dashboard }
    }
    return
}

# Publish by renaming a new sibling only after every staged file passes verification.
$stage = Join-Path $base ($profileName + '.stage-' + [Guid]::NewGuid().ToString('N'))
if ([IO.Directory]::Exists($stage)) { throw 'Staging conflict. Retry installation.' }
$client = $null
try {
    if ($Dashboard -and @(Get-Process | Where-Object { $_.ProcessName -in 'vodka','larp','game_scarlett_master','ViceVisor-Launch' }).Count) {
        throw 'Close the game and Vice Visor before installing the dashboard.'
    }
    [void][IO.Directory]::CreateDirectory("$stage\runtime")
    if (!$Dashboard) {
        foreach ($dir in 'data','cache') { [void][IO.Directory]::CreateDirectory("$stage\$dir") }
    }
    if ($Fresh) {
        & "$PSScriptRoot\Save-BikePrerequisites.ps1" -Destination "$stage\runtime"
    }
    [void][IO.Directory]::CreateDirectory("$stage\runtime\mods")
    if (!$PackageDirectory) {
        Add-Type -AssemblyName System.Net.Http
        $client = [Net.Http.HttpClient]::new()
        $client.MaxResponseContentBufferSize = 40MB
        $client.Timeout = [TimeSpan]::FromMinutes(4)
        $client.DefaultRequestHeaders.UserAgent.ParseAdd('ViceVisor-EMoto/0.4.4')
    }
    foreach ($name in $assets.Keys) {
        $dst = "$stage\runtime\$name"
        if ($PackageDirectory) { [IO.File]::Copy($local[$name],$dst) }
        else {
            $leaf = [IO.Path]::GetFileName($name)
            Write-Host "Downloading $leaf"
            $bytes = $client.GetByteArrayAsync("$release/$leaf").GetAwaiter().GetResult()
            if ($bytes.Length -ne $sizes[$name]) { throw "Unexpected download size for $leaf" }
            [IO.File]::WriteAllBytes($dst,$bytes)
        }
        Assert-BikeFile $dst $assets[$name] $sizes[$name]
    }
    if (!$assets.ContainsKey($notice)) { [IO.File]::WriteAllText("$stage\Notices-link.txt","$release/$notice") }
    foreach ($name in $files.Keys) {
        $dst = "$stage\runtime\$name"
        [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dst))
        [IO.File]::Copy("$source\$name",$dst)
        Assert-BikeFile $dst $files[$name]
    }
    if ($Fresh) {
        $verified = Get-SupportFiles "$stage\runtime"
        if ($verified.Count -ne 202) { throw 'Unexpected clean runtime. Verify the extracted package.' }
        Assert-BikeFile "$stage\runtime\licenses\ViceHook-LICENSE.txt" '9E8D8A269B27678D68D53AD7BC4289829D007ADA86C7D6BD1E9B8234D0905013'
        Assert-BikeFile "$stage\runtime\licenses\ViceHook-NOTICE.md" '7F3F6F717EA8DB1DC49047624F51963DDAD798D09DC10C21A4147B0C4F1A7814'
    }
    if ($Dashboard) {
        & "$PSScriptRoot\New-BikeDashboard.ps1" -Stage $stage -GameExe $game
    } else {
        [IO.File]::WriteAllText("$stage\$marker",$game)
    }
    Assert-PlainPath $stage
    Assert-PlainPath $homeDir
    [IO.Directory]::Move($stage,$homeDir)
} catch {
    Write-Warning "Installation did not complete. Any partial files remain in $stage"
    throw
} finally { if ($client) { $client.Dispose() } }
if ($Dashboard) { Write-Host 'Vice Visor is ready. Open Play Vice Visor.cmd to start the dashboard.' }
else { Write-Host 'Installed all four E-Motos. Start Play-Bikes.cmd when you are ready. Your first ride starts with fresh saves.' }
