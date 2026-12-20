#requires -Version 5.1
<#
.SYNOPSIS
Fetch the minimum Windows x64 dependencies into an empty E-Moto staging folder.
.DESCRIPTION
Verify each archive before opening it. Copy only the pinned native libraries and
their notices. No archive file names are used as destination paths, and nothing
from a download is executed. The caller owns staging and final installation.
#>
[CmdletBinding()]
param([Parameter(Mandatory)][ValidateNotNullOrEmpty()][string]$Destination)
$ErrorActionPreference = 'Stop'
if ([Environment]::OSVersion.Platform -ne 'Win32NT' -or ![Environment]::Is64BitOperatingSystem) {
    throw 'E-Moto needs 64-bit Windows.'
}

# Keep SDL3 and Agility in sync with Vice-Visor/launcher/desktop/RuntimeFiles.cs.
# ViceHook is the same Windows x64 release pinned in Vice-Visor/docs/install.md.
$packages = @(
    @{
        Name='SDL3 3.4.20'
        Url='https://github.com/libsdl-org/SDL/releases/download/release-3.4.20/SDL3-3.4.20-win32-x64.zip'
        Size=1166032
        Hash='368BED8B24E44AD9EA372990814F2343FCFB9E468ABB7F8F4A3BC146C7304752'
        Members=@(
            @{ Entry='SDL3.dll'; Target='SDL3.dll'; Size=2848768
               Hash='66844F10251CC1C10619ED5D8E4E3224F564900EE6D69BA87D63DE782ADDAE40' }
            @{ Entry='LICENSE.txt'; Target='sdl3-license.txt'; Size=884
               Hash='1C040B8271B37E5076359F8FD54240E371114112924D2DF81EF87C7D6A1DFDFD' }
        )
    }
    @{
        Name='Direct3D 12 Agility SDK 1.620.2'
        Url='https://api.nuget.org/v3-flatcontainer/microsoft.direct3d.d3d12/1.620.2/microsoft.direct3d.d3d12.1.620.2.nupkg'
        Size=35006223
        Hash='70489669C2BBEAF318B62D72B0AC3E753D521387BFC848C9763791C4E920BFCC'
        Members=@(
            @{ Entry='build/native/bin/x64/D3D12Core.dll'; Target='D3D12\D3D12Core.dll'; Size=4874024
               Hash='70A6D47D335B4A15180544C01A35B84474522A369DC582D85FE057313A3AEAA0' }
            @{ Entry='LICENSE.txt'; Target='D3D12\LICENSE.txt'; Size=13152
               Hash='C30B054818F141F016901BBB6260069BED3BDB0EE30BBAD52F389258EC1A50AF' }
            @{ Entry='LICENSE-CODE.txt'; Target='D3D12\LICENSE-CODE.txt'; Size=1093
               Hash='903DF5512F7D02609FED0C780A9B704F5A3EEB6E4D84EBE42A29845C81899A3C' }
        )
    }
    @{
        Name='ViceHook 0.9.0'
        Url='https://github.com/0x000NULL/vicehook/releases/download/v0.9.0/ViceHook-0.9.0-windows-x64.zip'
        Size=1583408
        Hash='3816DA41E86A65F8E4149C56A2B759E54FF674DAE5B39995FD063743F2FD771F'
        Members=@(
            @{ Entry='bin/ViceHook.dll'; Target='mods\ViceHook.dll'; Size=1090560
               Hash='09A195F4CA558CF93AC284F2EFB161A5BD6958C11A4FDE89C2E689F049151541' }
            @{ Entry='LICENSE'; Target='licenses\ViceHook-LICENSE.txt'; Size=1193
               Hash='9E8D8A269B27678D68D53AD7BC4289829D007ADA86C7D6BD1E9B8234D0905013' }
            @{ Entry='NOTICE.md'; Target='licenses\ViceHook-NOTICE.md'; Size=2880
               Hash='7F3F6F717EA8DB1DC49047624F51963DDAD798D09DC10C21A4147B0C4F1A7814' }
        )
    }
)

function Assert-StagingPath([string]$Path) {
    if ($Path -notmatch '^[A-Za-z]:\\[^:*?"<>|\r\n]+$' -or
        [IO.DriveInfo]::new($Path.Substring(0,3)).DriveType -eq 'Network') {
        throw 'Choose a staging folder on a local drive.'
    }
    for ($p=$Path; $p; $p=[IO.Path]::GetDirectoryName($p)) {
        try { $attrs = [IO.File]::GetAttributes($p) }
        catch [IO.FileNotFoundException] { continue }
        catch [IO.DirectoryNotFoundException] { continue }
        if (($attrs -band [IO.FileAttributes]::ReparsePoint) -or !($attrs -band [IO.FileAttributes]::Directory)) {
            throw "Staging requires ordinary folders. Check $p"
        }
    }
}
function Assert-EmptyStage([string]$Path) {
    Assert-StagingPath $Path
    if ([IO.Directory]::Exists($Path) -and [IO.Directory]::GetFileSystemEntries($Path).Length) {
        throw "Use an empty staging folder. Existing files left untouched in $Path"
    }
}
function Assert-PinnedData([byte[]]$Bytes, [hashtable]$Pin, [string]$Label) {
    if ($Bytes.Length -ne $Pin.Size) { throw "Unexpected size for $Label." }
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        if ([BitConverter]::ToString($sha.ComputeHash($Bytes)).Replace('-','') -ne $Pin.Hash) {
            throw "SHA-256 mismatch for $Label."
        }
    } finally { $sha.Dispose() }
}

$root = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)
Assert-EmptyStage $root
Add-Type -AssemblyName System.Net.Http
Add-Type -AssemblyName System.IO.Compression
$payloads = @{}
$client = [Net.Http.HttpClient]::new()
try {
    $client.Timeout = [TimeSpan]::FromMinutes(4)
    $client.MaxResponseContentBufferSize = 36MB
    $client.DefaultRequestHeaders.UserAgent.ParseAdd('ViceVisor-EMoto/0.4.4')
    foreach ($package in $packages) {
        Write-Host "Downloading and verifying $($package.Name)"
        $bytes = $client.GetByteArrayAsync($package.Url).GetAwaiter().GetResult()
        Assert-PinnedData $bytes $package $package.Name
        $stream = [IO.MemoryStream]::new($bytes,$false)
        try {
            $zip = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Read)
            try {
                foreach ($member in $package.Members) {
                    $entry = $zip.GetEntry($member.Entry)
                    if (!$entry -or $entry.Length -ne $member.Size) {
                        throw "Missing or incorrect archive member for $($member.Target)."
                    }
                    $reader = [IO.BinaryReader]::new($entry.Open())
                    try { $data = $reader.ReadBytes($member.Size) }
                    finally { $reader.Dispose() }
                    Assert-PinnedData $data $member $member.Target
                    $payloads.Add($member.Target,$data)
                }
            } finally { $zip.Dispose() }
        } finally { $stream.Dispose() }
    }
} finally { $client.Dispose() }

# Verify all eight members before writing any of them, then check the stage
# again in case the destination changed while the downloads were in progress.
Assert-EmptyStage $root
foreach ($name in $payloads.Keys) {
    $target = [IO.Path]::Combine($root,$name)
    $parent = [IO.Path]::GetDirectoryName($target)
    Assert-StagingPath $parent
    [void][IO.Directory]::CreateDirectory($parent)
    Assert-StagingPath $parent
    $file = [IO.File]::Open($target,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try { $file.Write($payloads[$name],0,$payloads[$name].Length) }
    finally { $file.Dispose() }
}
Write-Host 'Verified SDL3, Direct3D 12, ViceHook and their notices.'
