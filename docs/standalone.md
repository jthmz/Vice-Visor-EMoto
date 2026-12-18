# Vice Visor E-Moto · Four bikes, one shortcut

**Already on Vice Visor 0.4.4?** Go straight to **F10 → Spawn → E-Moto**. You can ride the four bikes in regular Play, including Mandy mode.

**Prefer a separate ride?** This Windows installer skips the dashboard and starts a fresh offline story profile. It still runs the Vice Visor 0.4.4 game runner and F10 plugin. The four models are built into that renderer. Copying loose model files into stock VODKA won't activate them.

## What you need

- Windows x64 with Windows PowerShell 5.1 and your own offline story build 1.0.2.1.
- A trusted, working VODKA 0.7.6 release folder with its shader-replace, SDL3, D3D12 and license files, plus ViceHook 0.9.0 in mods. The installer checks any supported optional graphics folders it finds. See [Windows setup](https://github.com/jthmz/Vice-Visor/blob/main/docs/install.md).
- Internet for the first setup, or the [0.4.4 release files](https://github.com/jthmz/Vice-Visor/releases/tag/vice-visor-v0.4.4) for offline setup. Keep about 500 MB free for installation and extra room for the shader cache.

## First ride

1. **Extract All** and keep the tools folder with both command files. Review the scripts before running. Use a regular Windows account.
2. Open **Install-Bikes.cmd** once. It checks your Americas Launcher setup and can use a compatible Vice Visor runtime if ViceHook is missing there. The installer downloads the matching runner, plugin and third-party notices from GitHub and checks their sizes and SHA-256 hashes. It copies approved dependencies from your existing runtime. No original game files, mods or saves are bundled in this ZIP.
3. Close any running game and Vice Visor launcher normally. Open **Play-Bikes.cmd**. Keep the command window open during play. This profile starts with new settings and saves. The first load can take time to build a shader cache.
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

Use the first command before installation and the second after installation. To override detection, change the example paths to your own. The release folder contains SDL3.dll, shader-replace and mods.

```powershell
.\Install-Bikes.cmd -SourceDirectory "D:\VODKA\target\release" -GameExe "D:\Games\game\game_scarlett_master.exe"
```

For offline setup add `-PackageDirectory "D:\Downloads\vice-visor-v0.4.4"` to the install command. That folder must contain vodka.exe and ViceVisor.asi from the same release. Include THIRD-PARTY-NOTICES.txt if available. Otherwise the installer saves the official notices link. A failed hash check means you should verify your source files and versions before trying again.

## Back up or remove the separate profile

Close the game normally. In File Explorer, open `%LOCALAPPDATA%\ViceVisor-EMoto`. Keep a backup of **data** for saves and settings. Move the entire **ViceVisor-EMoto** folder to a backup location to remove this profile. Keep the extracted shortcut folder if you plan to restore it. Regular Play, Mandy and your original VODKA installation are separate.

The installer refuses to overwrite an existing profile. The standalone copy stays on 0.4.4 and has no auto-updater. A failed setup may leave an unfinished folder named ViceVisor-EMoto.stage- followed by a random ID. The error gives its exact path.

## Credits

[Watch the four bikes](https://youtu.be/DnbWiSzSdKM) · [Joe Martin / MAXAPACITY](https://www.youtube.com/@MAXAPACITY) · [Project and source](https://github.com/jthmz/Vice-Visor)

Light Bee X and Ultra Bee models by MAXAPACITY. Volta 72 and Ember MX use running gear adapted from [tevy's CC0 Dirt Bike](https://tevy.dev/models/dirt-bike). Ember MX is an original VARG-inspired build. Independent fan project for offline use.
