#requires -Version 5.1
# A local Windows front door. Rendering a preview only invokes read-only preflight.
[CmdletBinding()]
param([string]$Preview, [switch]$Launcher, [string]$GameExe, [string]$SourceDirectory, [switch]$Fresh)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$installer = Join-Path $PSScriptRoot 'Install-StandaloneBikes.ps1'
$packaged = [IO.File]::Exists("$PSScriptRoot\Bike-Shaders.sha256")
$withDashboard = $packaged -and [IO.File]::Exists("$PSScriptRoot\New-BikeDashboard.ps1")
$desktopHome = Join-Path $env:LOCALAPPDATA 'ViceVisor'
$profileRoot = Join-Path $env:LOCALAPPDATA 'ViceVisor-EMoto'
$guide = 'https://github.com/jthmz/Vice-Visor/blob/main/docs/install.md'
$screen = @{ Launcher=[bool]$Launcher; Ready=$null; Job=$null; Fresh=[bool]$Fresh; Game=$GameExe; Source=$SourceDirectory }
$window = [Windows.Forms.Form]::new()
$window.Text = 'Vice Visor    /    E-Moto setup'
$window.StartPosition = 'CenterScreen'
$window.FormBorderStyle = 'FixedDialog'
$window.MaximizeBox = $false
$window.ShowIcon = $false
$window.ClientSize = [Drawing.Size]::new(912,576)
$window.AutoScaleMode = 'None'
$night = '#0D1020'; $panel = '#1D2238'; $mint = '#58EDD1'; $gold = '#FFE58D'; $text = '#F5F7FF'; $soft = '#B5C0DA'
function ColorOf($hex) { [Drawing.ColorTranslator]::FromHtml($hex) }
$window.BackColor = ColorOf $night
$window.ForeColor = ColorOf $text
$art = [Windows.Forms.PictureBox]::new()
$art.SetBounds(0,0,324,576)
$art.SizeMode = 'StretchImage'
$art.Image = [Drawing.Image]::FromFile("$PSScriptRoot\ride.jpg")
$window.Controls.Add($art)

function New-Word($label,$x,$y,$width,$height,$size,$ink=$text,$bold=$false) {
    $c = [Windows.Forms.Label]::new()
    $c.Text = $label
    $c.SetBounds($x,$y,$width,$height)
    $c.ForeColor = ColorOf $ink
    $style = if ($bold) { [Drawing.FontStyle]::Bold } else { [Drawing.FontStyle]::Regular }
    $c.Font = [Drawing.Font]::new('Segoe UI',[single]$size,$style,[Drawing.GraphicsUnit]::Pixel)
    $c.UseMnemonic = $false
    $window.Controls.Add($c)
    return $c
}
function New-Key($label,$x,$y,$width,$height) {
    $c = [Windows.Forms.Button]::new()
    $c.Text = $label
    $c.SetBounds($x,$y,$width,$height)
    $c.FlatStyle = 'Flat'
    $c.FlatAppearance.BorderSize = 0
    $c.Cursor = 'Hand'
    $c.Font = [Drawing.Font]::new('Segoe UI',15,[Drawing.FontStyle]::Bold,[Drawing.GraphicsUnit]::Pixel)
    $c.BackColor = ColorOf $panel
    $c.ForeColor = ColorOf $text
    $window.Controls.Add($c)
    return $c
}
function Show-Key($c,$active) {
    if ($active) { $c.BackColor = ColorOf $mint; $c.ForeColor = ColorOf $night }
    else { $c.BackColor = ColorOf $panel; $c.ForeColor = ColorOf $text }
}

$null = New-Word 'MAXAPACITY     /     E-MOTO                                       WINDOWS   0.4.4' 355 23 535 22 13 $mint $true
$heading = New-Word 'Choose your setup' 352 47 534 53 35 $text $true
$bikes = New-Key 'Bikes only' 358 111 254 46
$full = New-Key 'Vice Visor + VODKA' 622 111 258 46
$intro = New-Word '' 355 174 532 65 15 $soft
$game = New-Key 'Choose game' 358 244 161 36
$folder = New-Key 'Use my runtime' 528 244 174 36
$auto = New-Key 'Auto detect' 712 244 168 36
$status = New-Word '' 355 299 531 31 19 $gold $true
$details = [Windows.Forms.TextBox]::new()
$details.Multiline = $true
$details.ReadOnly = $true
$details.BorderStyle = 'None'
$details.BackColor = ColorOf $night
$details.ForeColor = ColorOf $soft
$details.Font = [Drawing.Font]::new('Segoe UI',15,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel)
$details.SetBounds(358,336,523,120)
$details.ScrollBars = 'Vertical'
$window.Controls.Add($details)
$primary = New-Key 'Check files' 358 473 337 47
Show-Key $primary $true
$clean = New-Key 'Clean setup' 706 473 174 47
$footer = New-Word 'Already on 0.4.4?     F10   >   Spawn   >   E-Moto' 355 536 525 26 14 $mint $true
$timer = [Windows.Forms.Timer]::new()
$timer.Interval = 200
function Show-Note($title,$message,$ink=$gold) {
    $status.Text = $title
    $status.ForeColor = ColorOf $ink
    $details.Text = $message -replace '\r?\n',[Environment]::NewLine
    $details.ScrollBars = 'None'
    if ($details.GetLineFromCharIndex($details.TextLength) -ge [math]::Floor($details.Height/$details.Font.Height)) {
        $details.ScrollBars = 'Vertical'
    }
    $details.SelectionStart = 0
    $details.ScrollToCaret()
}
function Show-Setup {
    $screen.Ready = $null
    $screen.Action = 'check'
    Show-Key $bikes (!$screen.Launcher)
    Show-Key $full $screen.Launcher
    $primary.Enabled = $true
    $exists = [IO.Directory]::Exists($profileRoot)
    $already = [IO.Directory]::Exists($desktopHome)
    $pickGame = if ($screen.Launcher) { $withDashboard -and !$already } else { !$exists }
    $game.Visible = $pickGame
    $folder.Visible = $auto.Visible = !$screen.Launcher -and !$exists
    $clean.Visible = !$screen.Launcher -and !$exists -and $packaged -and !$screen.Fresh
    $game.Text = if ($screen.Game) { 'Change game' } else { 'Choose game' }
    if ($screen.Launcher -and !$pickGame) {
        $intro.Text = 'Keep your story and use the Vice Visor dashboard for Play, settings and signed updates. The same four bikes work in regular Play and Mandy mode.'
        $status.Top = 251
        $details.SetBounds(358,293,523,159)
        if ([IO.File]::Exists("$desktopHome\ViceVisor-Launch.exe")) {
            Show-Note 'You already have Vice Visor' ("Choose Play in your dashboard and open F10 > Spawn > E-Moto on foot. If the bikes are missing, open Updates and check your signed release." + [Environment]::NewLine + [Environment]::NewLine + "Nothing in your installation was changed.") $mint
            $primary.Text = 'Open my dashboard'
            $screen.Action = 'open'
            return
        } elseif ($already) {
            Show-Note 'Existing folder left untouched' "Back up the folder below and review the installation guide before changing anything. You can still choose Bikes only.$([Environment]::NewLine)$desktopHome"
        } else {
            Show-Note 'Use the Windows installation guide' "This source folder does not include the clean dashboard package. Use the regular Windows installation guide for a working Americas VODKA installation." $mint
        }
        $primary.Text = 'Open setup guide on GitHub'
        $screen.Action = 'guide'
        return
    }
    $status.Top = 299
    $details.SetBounds(358,336,523,120)
    $intro.Text = 'Four bikes, the full F10 menu and a fresh story. Your saves and settings stay separate. No dashboard. Manual updates.'
    $primary.Text = 'Check again'
    try {
        if ($screen.Launcher) {
            $intro.Text = 'Play on VODKA with your regular story saves, a dashboard and signed updates. Back up your saves first. Other launchers stay untouched.'
            $choices = @{ Dashboard=$true; Check=$true; PassThru=$true }
            if ($screen.Game) { $choices.GameExe = $screen.Game }
            $info = & $installer @choices 6>$null
            Show-Note 'Ready for full setup' ("Build the dashboard locally. Download VODKA 0.7.6 with Vice Visor 0.4.4, ViceHook 0.9.0, Direct3D 12 and SDL3." + [Environment]::NewLine + [Environment]::NewLine + "Game   " + $info.GameExe) $mint
            $primary.Text = 'Install Vice Visor + VODKA'
            $screen.Ready = $info
            return
        }
        if ($exists) {
            $info = & $installer -Play -Check -PassThru 6>$null
            Show-Note 'Ready to ride' ("Close your game and dashboard. Open Play-Bikes.cmd in this folder. Stand on foot and press F10 > Spawn > E-Moto." + [Environment]::NewLine + [Environment]::NewLine + $info.ProfileDirectory) $mint
            $primary.Text = 'Done'
            $screen.Ready = $info
            return
        }
        $choices = @{ Check=$true; PassThru=$true }
        if ($screen.Game) { $choices.GameExe = $screen.Game }
        if ($screen.Source) { $choices.SourceDirectory = $screen.Source }
        if ($screen.Fresh) { $choices.Fresh = $true }
        try { $info = & $installer @choices 6>$null }
        catch {
            # A chosen folder is authoritative. Never silently substitute another one.
            if ($screen.Source -or $screen.Fresh -or !$packaged -or $_.Exception.Message -notlike 'No compatible VODKA*') { throw }
            $info = & $installer @choices -Fresh 6>$null
        }
        if ($info.Fresh) {
            Show-Note 'Clean setup available' ("Download VODKA 0.7.6 with Vice Visor 0.4.4, ViceHook 0.9.0, Direct3D 12 and SDL3. No other launcher needed." + [Environment]::NewLine + [Environment]::NewLine + "Game   " + $info.GameExe) $mint
            $primary.Text = 'Download and install separately'
            $clean.Visible = $false
        } else {
            Show-Note 'Compatible support files found' ("Download the 0.4.4 runner and plugin. Reuse verified support files from the folder below." + [Environment]::NewLine + "Game   " + $info.GameExe + [Environment]::NewLine + "Files     " + $info.SourceDirectory) $mint
            $primary.Text = 'Install separate copy'
        }
        $screen.Ready = $info
    } catch {
        $msg = $_.Exception.Message
        $title = 'Check the selected files'
        if ($exists -and !$screen.Launcher) {
            $title = 'Existing profile needs attention'
            $msg = "Keep a backup of your data folder. Nothing was replaced." + [Environment]::NewLine + $msg
        } elseif ($msg -match 'game_scarlett|GameExe|game header|offline story|Americas Launcher' -or
                  (!$screen.Game -and $msg -match 'JSON')) {
            $screen.Action = 'browse'
            foreach ($key in $game,$folder,$clean,$auto) { $key.Visible = $false }
            $status.Top = 251
            $details.SetBounds(358,293,523,159)
            $title = if ($screen.Game) { 'Choose a compatible game' } else { 'First, find your game' }
            $primary.Text = 'Choose game file'
            $msg = "Open the folder with your offline 1.0.2.1 game and select" + [Environment]::NewLine +
                "game_scarlett_master.exe" + [Environment]::NewLine + [Environment]::NewLine +
                "You can keep using your other launcher. Setup checks the game file without running it. No download starts until you choose Install."
            if ($screen.Game) { $msg = $msg + [Environment]::NewLine + "The last selection did not match this build." }
        }
        Show-Note $title $msg
    }
}
function Set-Busy($busy) {
    foreach ($key in $bikes,$full,$game,$folder,$auto,$clean,$primary) { $key.Enabled = !$busy }
    $window.UseWaitCursor = $busy
}
function Install-CheckedProfile($info) {
    if ($Preview -or !$info -or $info.Installed -or $screen.Job) { return }
    # Pin the paths displayed during review. The installer revalidates them all.
    $ps = [PowerShell]::Create()
    try {
        $null = $ps.AddCommand($installer).AddParameter('GameExe',$info.GameExe)
        if ($info.Dashboard) { $null = $ps.AddParameter('Dashboard',$true) }
        elseif ($info.Fresh) { $null = $ps.AddParameter('Fresh',$true) }
        else { $null = $ps.AddParameter('SourceDirectory',$info.SourceDirectory) }
        $screen.Job = @{ Shell=$ps; Handle=$ps.BeginInvoke() }
        Set-Busy $true
        Show-Note 'Setting up your ride' 'Downloading and checking files. Keep this window open until verification finishes.'
        $timer.Start()
    } catch { $ps.Dispose(); $screen.Job=$null; Set-Busy $false; Show-Note 'Setup paused' $_.Exception.Message }
}
$timer.Add_Tick({
    $job = $screen.Job
    if (!$job) { return }
    if (!$job.Handle.IsCompleted) {
        if ($job.Shell.Streams.Information.Count) { $details.Text = [string]$job.Shell.Streams.Information[-1] }
        return
    }
    $timer.Stop()
    $failure = $null
    try {
        $null = $job.Shell.EndInvoke($job.Handle)
        if ($job.Shell.HadErrors) { $failure = [string]$job.Shell.Streams.Error[-1] }
    }
    catch { $failure = $_.Exception.GetBaseException().Message }
    finally { $job.Shell.Dispose(); $screen.Job=$null; Set-Busy $false }
    if ($failure) {
        $screen.Ready = $null
        $screen.Action = 'check'
        $primary.Text = 'Check again'
        Show-Note 'Install did not finish' $failure
    } else { Show-Setup }
})
$window.Add_FormClosing({ param($sender,$eventArgs) if ($screen.Job) { $eventArgs.Cancel = $true } })
$bikes.Add_Click({ $screen.Launcher = $false; Show-Setup })
$full.Add_Click({ $screen.Launcher = $true; Show-Setup })
$auto.Add_Click({ $screen.Source = ''; $screen.Fresh = $false; $screen.Game = ''; Show-Setup })
$clean.Add_Click({ $screen.Source = ''; $screen.Fresh = $true; Show-Setup })
function Select-OfflineGame {
    $pick = [Windows.Forms.OpenFileDialog]::new()
    $pick.Title = 'Select your offline game'
    $pick.Filter = 'Offline game|game_scarlett_master.exe'
    try { if ($pick.ShowDialog($window) -eq 'OK') { $screen.Game=$pick.FileName; Show-Setup } }
    finally { $pick.Dispose() }
}
$game.Add_Click({ Select-OfflineGame })
$folder.Add_Click({
    $pick = [Windows.Forms.FolderBrowserDialog]::new()
    $pick.Description = 'Select a trusted release folder with shader-replace, SDL3, D3D12 and mods.'
    $pick.ShowNewFolderButton = $false
    try { if ($pick.ShowDialog($window) -eq 'OK') { $screen.Source=$pick.SelectedPath; $screen.Fresh=$false; Show-Setup } }
    finally { $pick.Dispose() }
})
$primary.Add_Click({
    if ($screen.Action -eq 'open') {
        Start-Process -FilePath "$desktopHome\ViceVisor-Launch.exe" -WorkingDirectory $desktopHome -ArgumentList '--home' -WindowStyle Normal
        $window.Close()
    }
    elseif ($screen.Action -eq 'guide') { Start-Process -FilePath $guide -WindowStyle Normal }
    elseif ($screen.Action -eq 'browse') { Select-OfflineGame }
    elseif (!$screen.Ready) { Show-Setup }
    elseif ($screen.Ready.Installed) { $window.Close() }
    else { Install-CheckedProfile $screen.Ready }
})
try {
    Show-Setup
    if ($Preview) {
        $bitmap = [Drawing.Bitmap]::new($window.ClientSize.Width,$window.ClientSize.Height)
        $graphics = [Drawing.Graphics]::FromImage($bitmap)
        try {
            $graphics.Clear($window.BackColor)
            foreach ($c in $window.Controls) {
                # Render controls without opening a window or firing clicks.
                $null = $c.Handle
                if ($c -in @($game,$folder,$auto,$clean)) {
                    if ($screen.Action -eq 'browse') { continue }
                    if ($screen.Launcher -and ($c -ne $game -or !$withDashboard -or [IO.Directory]::Exists($desktopHome))) { continue }
                    if (!$screen.Launcher -and [IO.Directory]::Exists($profileRoot)) { continue }
                }
                if ($c -eq $clean -and (!$packaged -or $screen.Fresh -or $screen.Ready.Fresh)) { continue }
                $c.DrawToBitmap($bitmap,$c.Bounds)
            }
            $bitmap.Save($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Preview),[Drawing.Imaging.ImageFormat]::Png)
        } finally { $graphics.Dispose(); $bitmap.Dispose() }
    } else { [void]$window.ShowDialog() }
} finally { $timer.Dispose(); $art.Image.Dispose(); $window.Dispose() }
