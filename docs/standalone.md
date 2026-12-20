# Vice Visor E-Moto · Choose how to play

**Already on Vice Visor 0.4.4?** Go straight to **F10 → Spawn → E-Moto**. You can ride the four bikes in regular Play, including Mandy mode.

**New player?** Extract the setup ZIP and open **Start Here.cmd** on Windows. Both options run the same four electric models on the Vice Visor 0.4.4 build of VODKA 0.7.6. Choose based on which saves you want to use.

| You want | Choose | Start next time | Updates |
| --- | --- | --- | --- |
| A separate story, fresh saves and no dashboard | **Bikes only** | **Play-Bikes.cmd** | Manual |
| Your usual story saves, settings and dashboard | **Vice Visor + VODKA** | **Play Vice Visor.cmd** | Signed stable updates |

Both use the full F10 menu. If you're coming from LARP, LMB, GIMZZY, MiniXS, Darner, Foxhound or another wrapper, keep it installed. Choose your **game executable** in setup. The wizard sets up a separate VODKA runner. It never patches that other wrapper. The models depend on the Vice Visor renderer, so dropping them into a different runner won't enable them. Direct support for those wrappers remains untested.

## What you need

- Windows x64 with Windows PowerShell 5.1 and your own offline story build 1.0.2.1.
- Internet on first install and about 500 MB free plus room for the shader cache. The full package builds the dashboard locally with Windows .NET Framework. A clean install needs no Rust compiler, Git, other launcher or preinstalled mods.
- The setup ZIP includes the matching compiled VODKA shaders, their sources and licenses. Clean setup downloads [ViceHook 0.9.0](https://github.com/0x000NULL/vicehook/releases/tag/v0.9.0), Direct3D 12, SDL3 and the [Vice Visor 0.4.4 runner, plugin and notices](https://github.com/jthmz/Vice-Visor/releases/tag/vice-visor-v0.4.4). It verifies the pinned files before installation. ViceHook and the plugin run native code when you play. No game files or original model design files are included.
- The **source checkout** and the **setup ZIP** differ. Source alone supports reusing a trusted Vice Visor 0.7.6 runtime folder. A stock VODKA version label does not guarantee matching shaders. The smaller bikes-only ZIP can do a clean bike install and links to the regular [Windows setup](https://github.com/jthmz/Vice-Visor/blob/main/docs/install.md) for the dashboard.

## First ride

1. Close the game. Back up your regular saves. Use **Extract All**, keep the files together and review the scripts. Open **Start Here.cmd** as a regular user.
2. Pick a route. If the wizard needs a game, select **Choose game** and browse to your own **game_scarlett_master.exe**. On **Bikes only**, setup checks Americas first, then Vice Visor. It uses the first complete, compatible runtime. **Use my runtime** checks only the folder you select. **Clean setup** gets the minimum files online. Optional DLSS, XeSS and FSR support can come from a verified existing runtime or the full dashboard's Runtime screen.
3. Confirm **Install** after reading the summary. Keep setup open while files are checked. Use the command in the table to play. For Bikes only, leave the command window open during play. The first load may take time to build a shader cache.
4. Once you can move freely on foot, find level ground with space around you. Open **F10 → Spawn → E-Moto** and choose **Light Bee X**, **Ultra Bee**, **Volta 72** or **Ember MX**. Select **Spawn parked**. Keep the bike in view and stay within six meters.
5. Look at the parked bike from the side. Choose **Ride this bike → Confirm & mount**. Watch the fender move toward the rear wheel as the rider settles. Dismount to see it rebound. The rider's weight moves the body visually. The original vehicle still handles wheel contact and terrain.
6. Get off and choose **Restore original** before switching bikes. **F9** shows speed during a ride.

On a controller, hold **Menu / Options** for about 0.6 seconds, release and press **X / Square** for Spawn. Use **A / Cross** to select and **B / Circle** to go back.

## Check or choose your own folders

Open PowerShell in the extracted folder. Both checks are read-only and leave any running game alone. If Windows blocks a downloaded script, review the extracted files and your local script policy before continuing.

```powershell
.\Install-Bikes.cmd -Check
.\Play-Bikes.cmd -Check
```

Use the first command before reusing a runtime and the second after installing the standalone profile. For a new setup from the complete ZIP you can also check either route offline, then omit `-Check` to install.

```powershell
.\Install-Bikes.cmd -Fresh -GameExe "D:\Games\game\game_scarlett_master.exe" -Check
.\Install-Bikes.cmd -Dashboard -GameExe "D:\Games\game\game_scarlett_master.exe" -Check
```

To reuse a specific trusted folder, change these paths to your own. The release folder contains SDL3.dll, shader-replace, D3D12 and mods.

```powershell
.\Install-Bikes.cmd -SourceDirectory "D:\VODKA\target\release" -GameExe "D:\Games\game\game_scarlett_master.exe"
```

For offline setup add `-PackageDirectory "D:\Downloads\vice-visor-v0.4.4"` to the install command. That folder must contain vodka.exe and ViceVisor.asi from the same release. Include THIRD-PARTY-NOTICES.txt if available. Otherwise the installer saves the official notices link. A failed hash check means you should verify your source files and versions before trying again.

## Keep your progress

**Full setup** creates `%LOCALAPPDATA%\ViceVisor` only if it does not already exist. It records your selected executable in `game.json`, puts the runtime under `runtime` and uses your regular `%LOCALAPPDATA%\larp\data` saves. The dashboard checks signed releases. Updating VODKA elsewhere does not update this runtime. Open **Play Vice Visor.cmd** from the extracted package to return. An existing launcher stays in place. No duplicate desktop shortcuts are added.

**Bikes only** uses a different folder.

Close the game normally. In File Explorer, open `%LOCALAPPDATA%\ViceVisor-EMoto`. Keep a backup of **data** for saves and settings. Move the entire **ViceVisor-EMoto** folder to a backup location to remove this profile. Keep the extracted shortcut folder if you plan to restore it. Regular Play, Mandy and your original VODKA installation are separate.

The installer refuses to overwrite an existing profile. The standalone copy stays on 0.4.4 and has no auto-updater. A failed setup may leave an unfinished folder with `.stage-` followed by a random ID. Keep your installed folders and saves intact.

## Credits

[Watch the four bikes](https://youtu.be/DnbWiSzSdKM) · [Joe Martin / MAXAPACITY](https://www.youtube.com/@MAXAPACITY) · [Project and source](https://github.com/jthmz/Vice-Visor)

Light Bee X and Ultra Bee models by MAXAPACITY. Volta 72 and Ember MX use running gear adapted from [tevy's CC0 Dirt Bike](https://tevy.dev/models/dirt-bike). Ember MX is an original VARG-inspired build. Independent fan project for offline use.
