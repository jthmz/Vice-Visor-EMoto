#Requires -Version 5.1
<#
.SYNOPSIS
Build a clean E-Moto setup ZIP from a trusted local Vice Visor 0.7.6 build.
.DESCRIPTION
Pass the compiled shader-replace directory, its matching source checkout or
archive, and a new ZIP path in an existing folder. Writes a .zip.sha256 next
to the ZIP. Run this from a reviewed E-Moto checkout on the release machine.
The installer obtains the native runtime and bikes separately.
Pass -LauncherSourceRoot and -SignedReceipt together to add the desktop
launcher build inputs. The launcher checkout may include newer dashboard
changes than the exact 0.7.6 shader source archive supplied to -SourceRoot.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$ShaderDirectory,
    [Parameter(Mandatory)][string]$SourceRoot,
    [Parameter(Mandatory)][string]$OutputPath,
    [ValidateNotNullOrEmpty()][string]$LauncherSourceRoot,
    [ValidateNotNullOrEmpty()][string]$SignedReceipt
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression

$revision = 'fe74803dc7688ecf7da58cb49077549c301f0852'
$nameDigest = 'f202d8af838dc19cb010dd2df9850b5f6f5006484492524045f5992a259a45c4'
# SHA-256 over the sorted source manifest at the pinned Git commit, including
# the crate version metadata. Use the files as stored in Git, with LF endings.
$sourceDigest = '7c35e081a9ce6fa8f08d025b224c04d7750ca1001add5321b8caa6d0885825a3'
$nvidia = '191ecaed66eea3b1.compute.dxil'
$ascii = [Text.Encoding]::ASCII
$utf8 = [Text.UTF8Encoding]::new($false, $true)
$dashboard = $PSBoundParameters.ContainsKey('LauncherSourceRoot')
if ($dashboard -ne $PSBoundParameters.ContainsKey('SignedReceipt')) {
    throw 'Pass -LauncherSourceRoot and -SignedReceipt together or omit both.'
}

function Get-LocalPackagePath([string]$Path) {
    $full = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path)
    if ($full -notmatch '^[A-Za-z]:\\[^:]*$') { throw "Expected a local Windows path. Check $Path" }
    return [IO.Path]::GetFullPath($full)
}
function Assert-PlainPackagePath([string]$Path) {
    for ($p = [IO.Path]::GetFullPath($Path); $p; $p = [IO.Path]::GetDirectoryName($p)) {
        if ([IO.File]::GetAttributes($p) -band [IO.FileAttributes]::ReparsePoint) {
            throw "Linked files and directories cannot be packaged. Check $p"
        }
    }
}
function Read-PackageFile([string]$Path) {
    Assert-PlainPackagePath $Path
    $size = [IO.FileInfo]::new($Path).Length
    if ($size -lt 1 -or $size -gt 16MB) { throw "Unexpected file size. Check $Path" }
    $bytes = [IO.File]::ReadAllBytes($Path)
    if ($bytes.Length -ne $size) { throw "File changed during packaging. Check $Path" }
    return ,$bytes
}
function Get-PackageHash([byte[]]$Bytes) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash($Bytes)).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
}
function Assert-ShaderContainer([byte[]]$Bytes, [string]$Name) {
    if ($Bytes.Length -lt 36 -or [BitConverter]::ToUInt32($Bytes, 0) -ne 0x43425844 -or
        [BitConverter]::ToUInt32($Bytes, 24) -ne $Bytes.Length) { throw "Invalid DXBC header in $Name" }
    $count = [BitConverter]::ToUInt32($Bytes, 28)
    if ($count -lt 1 -or $count -gt 128 -or 32 + 4 * $count -gt $Bytes.Length) {
        throw "Invalid DXBC part count in $Name"
    }
    $dxil = $false
    for ($i = 0; $i -lt $count; $i++) {
        $offset = [BitConverter]::ToUInt32($Bytes, 32 + 4 * $i)
        if ($offset -lt 32 + 4 * $count -or $offset -gt $Bytes.Length - 8 -or
            [BitConverter]::ToUInt32($Bytes, $offset + 4) -gt $Bytes.Length - $offset - 8) {
            throw "Invalid DXBC part in $Name"
        }
        if ([BitConverter]::ToUInt32($Bytes, $offset) -eq 0x4c495844) { $dxil = $true }
    }
    if (!$dxil) { throw "Missing DXIL program in $Name" }
}
function Add-DashboardSources([string]$Root, [string]$ReceiptPath) {
    $prefix = 'tools/dashboard-source'
    $key = Read-PackageFile "$Root\launcher\ReleaseKey.xml"
    $receipt = Read-PackageFile $ReceiptPath
    if ((Get-PackageHash $key) -cne 'abf51165f60f0288dd75d5bffa21574ad046ec0d1c57696c7c5242dc3a374a4c' -or
        (Get-PackageHash $receipt) -cne '7d4f36cea8b527c5ac2f42b35a5e2debacb42781b4a35556df215296fa266b97') {
        throw 'Expected the public Vice Visor release key and official signed 0.4.4 receipt.'
    }
    $envelope = $utf8.GetString($receipt) | ConvertFrom-Json
    $payload = [Convert]::FromBase64String($envelope.payload)
    $signature = [Convert]::FromBase64String($envelope.signature)
    $rsa = [Security.Cryptography.RSA]::Create()
    try {
        $rsa.FromXmlString($utf8.GetString($key))
        if (!$rsa.VerifyData($payload, $signature, [Security.Cryptography.HashAlgorithmName]::SHA256,
                [Security.Cryptography.RSASignaturePadding]::Pkcs1)) {
            throw 'The Vice Visor receipt failed its signature check.'
        }
    } finally { $rsa.Dispose() }
    $entries.Add("$prefix/launcher/ReleaseKey.xml", $key)
    $entries.Add("$prefix/vice-visor.json", $receipt)

    # Keep the build-only dependency list explicit. Never include arbitrary
    # .cs files in the folder that the Mods Manager compiler enumerates.
    $inputs = @('scripts/Install-ViceVisorShortcut.ps1')
    foreach ($name in 'ViceVisor', 'Updates', 'Home', 'Cover', 'RuntimePanel', 'LarpCity', 'RuntimeFiles', 'SourceBuild') {
        $inputs += "launcher/desktop/$name.cs"
    }
    foreach ($name in 'Arcade', 'Artwork', 'Coast', 'Gallery', 'Lookbook', 'Manager', 'MandyPlay', 'Mascot',
        'ModsHome', 'ModStore', 'Opening', 'Outfits', 'SwapSettings', 'Tile') {
        $inputs += "launcher/desktop/mods/$name.cs"
    }
    foreach ($file in $inputs) {
        $data = Read-PackageFile "$Root\$file"
        if ($utf8.GetString($data).Contains([char]0)) { throw "Expected launcher source text. Check $file" }
        $entries.Add("$prefix/$file", $data)
    }

    # Both compilers embed the nine reviewed JPGs. Pin the binary art inputs
    # using the same manifest format as the shader source digest, in this order.
    $art = @('crates/larp-gpu/src/overlay/visor/mascot.rgba',
        'launcher/desktop/ViceVisor-Sunset.ico', 'launcher/desktop/ViceVisor-Mods.ico')
    foreach ($slot in 1..9) { $art += "launcher/desktop/mods/gallery/mandy-0$slot.jpg" }
    $artLines = foreach ($file in $art) {
        $data = Read-PackageFile "$Root\$file"
        $entries.Add("$prefix/$file", $data)
        "$(Get-PackageHash $data)  $file"
    }
    if ((Get-PackageHash $ascii.GetBytes(($artLines -join [char]10))) -cne 'd3aad06874e7855f7841f2496317e8d197a96a95b3c208c81352cb08d4065249') {
        throw 'The dashboard icons, mascot or nine gallery photos differ from the reviewed set.'
    }
}

$ShaderDirectory = Get-LocalPackagePath $ShaderDirectory
$SourceRoot = Get-LocalPackagePath $SourceRoot
$OutputPath = Get-LocalPackagePath $OutputPath
$sidecar = "$OutputPath.sha256"
if ([IO.Path]::GetExtension($OutputPath) -ine '.zip') { throw 'Choose a new .zip file.' }
foreach ($dir in $ShaderDirectory, $SourceRoot, $PSScriptRoot, ([IO.Path]::GetDirectoryName($OutputPath))) {
    Assert-PlainPackagePath $dir
    if (![IO.Directory]::Exists($dir)) { throw "Missing folder. Check $dir" }
}
foreach ($dest in $OutputPath, $sidecar) {
    if (Test-Path -LiteralPath $dest) { throw "Refusing to replace $dest" }
}

# Never copy a tree recursively. A local build can also contain unrelated
# binaries, configuration and user files. The build marker directories stay out.
$main = [Collections.Generic.List[string]]::new()
foreach ($folder in '', 'nvidia-od') {
    $dir = [IO.Path]::Combine($ShaderDirectory, $folder)
    Assert-PlainPackagePath $dir
    foreach ($item in [IO.DirectoryInfo]::new($dir).EnumerateFileSystemInfos()) {
        Assert-PlainPackagePath $item.FullName
        if ($item -is [IO.DirectoryInfo]) {
            if ($item.Name -ceq '.vodka-build' -or (!$folder -and $item.Name -ceq 'nvidia-od')) { continue }
        } elseif (!$folder -and $item.Name -cmatch '\A[0-9a-f]{16}\.(compute|pixel|vertex|mesh)\.(dxil|views|interface|cbvs|srvs|tsrvs|tuavs)\z') {
            $main.Add($item.Name)
            continue
        } elseif ($folder -and $item.Name -ceq $nvidia) {
            continue
        }
        throw "Unexpected shader directory entry. Check $($item.FullName)"
    }
}
$main.Sort([StringComparer]::Ordinal)
if ($main.Count -ne 195 -or (Get-PackageHash $ascii.GetBytes(($main -join [char]10))) -cne $nameDigest) {
    throw 'Expected the exact 195 base shader files from Vice Visor 0.7.6.'
}

# Keep the verified bytes in memory so the ZIP always matches the manifests.
$entries = [Collections.Generic.SortedDictionary[string,byte[]]]::new([StringComparer]::Ordinal)
$sources = [Collections.Generic.List[string]]::new()
$sources.AddRange([string[]]@(
    'LICENSE', 'apps/larp/Cargo.toml', 'apps/larp/build.rs', 'apps/larp/build_support/shader_output.rs'
))
foreach ($include in 'README.md', 'ped_mesh_common.hlsli', 'prop_foliage_gbuffer.hlsli', 'tiled_light_rect.hlsli',
    'trace_shadow_rays.hlsli', 'view_heap_layout.hlsli', 'volumetric_froxel_march.hlsli') {
    $sources.Add("shaders/replace/$include")
}
foreach ($name in $main) { $sources.Add('shaders/replace/' + ($name -creplace '\.dxil$', '.hlsl')) }
$sources.Sort([StringComparer]::Ordinal)
$sourceLines = foreach ($file in $sources) {
    $data = Read-PackageFile "$SourceRoot\$file"
    "$(Get-PackageHash $data)  $file"
    if ($file -ceq 'LICENSE') { $entries.Add('LICENSE', $data) }
    elseif ($file -cne 'apps/larp/Cargo.toml') { $entries.Add("source/$file", $data) }
}
if ((Get-PackageHash $ascii.GetBytes(($sourceLines -join [char]10))) -cne $sourceDigest) {
    throw "Source files do not match $revision. Use an unmodified source archive with LF line endings."
}
$note = @"
E-Moto setup for Vice Visor
Joe Martin (MAXAPACITY) and the Vice Visor contributors
https://github.com/jthmz/Vice-Visor-EMoto

Shader sources and build scripts from Vice Visor, based on VODKA 0.7.6
https://github.com/jthmz/Vice-Visor/tree/$revision
https://github.com/skuza-oss/vodka/tree/v0.7.6
Credit to the VODKA and larp contributors. See LICENSE at the root of the ZIP.

To reproduce the shaders, use the complete Vice Visor checkout at the commit
linked above and its documented Windows build prerequisites. From its root run
cargo build --locked --release -p larp --bin vodka

The included apps/larp/build.rs and build_support/shader_output.rs describe
how the sources in shaders/replace produce the compiled shader-replace files,
including the nvidia-od variant. Bytecode can vary by compiler version.
The setup manifest records the SHA-256 of each packaged shader file.
"@
if ($dashboard) {
    Add-DashboardSources (Get-LocalPackagePath $LauncherSourceRoot) (Get-LocalPackagePath $SignedReceipt)
    $note += [char]10 + @"

Vice Visor desktop launcher by Joe Martin and the Vice Visor contributors
https://github.com/jthmz/Vice-Visor
The included desktop source snapshot in tools/dashboard-source is licensed
under GPL-3.0-or-later. See LICENSE at the root of the ZIP. The dashboard is
built locally on Windows by scripts/Install-ViceVisorShortcut.ps1 -BuildOnly.
The signed 0.4.4 receipt covers the game runner and plugin. The desktop
source snapshot is a separate local build and may include newer changes.
"@
}
$entries.Add('source/SOURCE.txt', $ascii.GetBytes($note.Replace("`r", '') + [char]10))
$main.Add("nvidia-od/$nvidia")
$shaderLines = foreach ($name in $main) {
    $data = Read-PackageFile "$ShaderDirectory\$name"
    $digest = Get-PackageHash $data
    if ($name.EndsWith('.dxil')) { Assert-ShaderContainer $data $name }
    elseif ($digest -cne (Get-PackageHash $entries["source/shaders/replace/$name"])) {
        throw "Shader metadata differs from the pinned source. Check $name"
    }
    $entries.Add("tools/shader-replace/$name", $data)
    "$digest  $name"
}
$entries.Add('tools/Bike-Shaders.sha256', $ascii.GetBytes(($shaderLines -join [char]10) + [char]10))
$setupFiles = @('Start Here.cmd', 'START-HERE.txt', 'Install-Bikes.cmd', 'Play-Bikes.cmd', 'docs/standalone.md',
    'tools/Bike-Setup.ps1', 'tools/Install-StandaloneBikes.ps1', 'tools/Save-BikePrerequisites.ps1', 'tools/ride.jpg')
if ($dashboard) { $setupFiles += @('Play Vice Visor.cmd', 'tools/New-BikeDashboard.ps1') }
foreach ($file in $setupFiles) {
    $data = Read-PackageFile "$PSScriptRoot\$file"
    if ($file -ceq 'tools/ride.jpg') {
        if ($data.Length -lt 5 -or $data[0] -ne 255 -or $data[1] -ne 216 -or $data[2] -ne 255 -or
            $data[-2] -ne 255 -or $data[-1] -ne 217) { throw 'The setup image must be a JPEG.' }
    } elseif ($utf8.GetString($data).Contains([char]0)) { throw "Expected a text file. Check $file" }
    $entries.Add($file, $data)
}

$memory = [IO.MemoryStream]::new()
try {
    $archive = [IO.Compression.ZipArchive]::new($memory, [IO.Compression.ZipArchiveMode]::Create, $true)
    try {
        foreach ($pair in $entries.GetEnumerator()) {
            $entry = $archive.CreateEntry($pair.Key, [IO.Compression.CompressionLevel]::Optimal)
            $entry.LastWriteTime = [DateTimeOffset]::new(2026, 12, 16, 0, 0, 0, [TimeSpan]::Zero)
            $stream = $entry.Open()
            try { $stream.Write($pair.Value, 0, $pair.Value.Length) }
            finally { $stream.Dispose() }
        }
    } finally { $archive.Dispose() }
    $zipBytes = $memory.ToArray()
} finally { $memory.Dispose() }
$zipHash = Get-PackageHash $zipBytes
$checksum = $utf8.GetBytes("$zipHash  $([IO.Path]::GetFileName($OutputPath))" + [char]10)

# Publish both files only after every input and the in-memory ZIP are complete.
$zipStream = [IO.File]::Open($OutputPath, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
try {
    $zipStream.Write($zipBytes, 0, $zipBytes.Length)
} finally { $zipStream.Dispose() }
$hashStream = [IO.File]::Open($sidecar, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
try {
    $hashStream.Write($checksum, 0, $checksum.Length)
} finally { $hashStream.Dispose() }
[pscustomobject]@{
    Package = $OutputPath
    SHA256 = $zipHash
    Bytes = $zipBytes.Length
    Entries = $entries.Count
    Shaders = $shaderLines.Count
    Source = $revision
}
