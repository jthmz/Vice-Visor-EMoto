# Vice Visor E-Moto

Three dirt-bike builds for offline **VODKA + Vice Visor** and a standalone 3D workbench for electric motorcycle designs. Created by **Joe Martin**.

![E-Moto Workbench showing the blue and yellow Firefly concept, race number 86, on a generic electric dirt bike](workbench.png)

**What you can ride today** · The Garage pack adds three saved builds. They use the game's original Sanchez, Manchez and Enduro models, sounds and gears. You can change their colors, save your own settings and park all three in Dream Garage. The pack leaves stock spawns alone.

**What you can design today** · Open [the offline showroom](showroom/index.html) from the extracted folder. The sample is a generic electric dirt bike with independent axles, editable race numbers and three color schemes. It stays in the viewer. The Light Bee X and Ultra Bee are [candidate models](MODELS.md) for a future conversion. Neither Surron model is installed by this pack.

## Install the three Garage builds

Use Windows with a Vice Visor build that includes **Garage**, **Smooth** and **NOS Burst**. Run regular Play once and close the game normally. This pack targets the default regular profile. Studio and custom data directories stay separate.

1. Extract the ZIP. Keep the folders together.
2. Open **Install.cmd**. It appends missing presets, skips identical builds, keeps your theme, and makes a backup if a Garage already exists. You need up to three free slots out of 32. If Windows blocks the script, use the manual method below.
3. Start **Play**, press **F10** or hold **Menu / Options**. Choose **Garage** using the shoulder buttons. From the first row press **Up** to jump to the end. Look for the numbered bikes below **Last ride**.
4. Open a bike, review the parts and choose **Spawn** in clear space. To request the driver's seat, first set **Spawn → After spawning a vehicle → Enter vehicle**. Press **F9** to see measured road speed.

| Showroom finish | Garage row | Paint | What to try |
| --- | --- | --- | --- |
| Firefly | Sanchez | Dark blue / yellow | Light Bee X inspiration. Smooth launches at 2× power and eases to 1× between 36 and 90 km/h. Factory dirt tires. |
| High Tide | Manchez | Dark blue / harbor blue | Ultra Bee inspiration. Sport holds 2× power. Factory dirt tires. |
| Afterglow | Enduro | Grey / violet | Supermoto kit and experimental street tires. Tap the gas, release, then quickly hold the second press for NOS Burst 5×. The game may keep the original tread. |

These are requested power settings. Grip, gearing and the surface affect actual speed. A race number or paint change made in the workbench stays in the workbench. The numbers do not appear on the in-game bikes.

**To remove** · Close the game and open **Remove.cmd**. The installer tracks the exact builds it added. It keeps earlier rows and custom edits. If duplicate rows make removal ambiguous, delete the unwanted copies in Garage. The installer retains rollback files beside the Garage. It does not replace game archives, install a DLL, or modify story money or graphics.

**Manual install** · With the game closed, find `%LOCALAPPDATA%\larp\data\7952987A\ram-assist`. Back up any existing `garage.txt`. If none exists, copy [presets/garage.txt](presets/garage.txt) into that folder. If one exists, preserve its header and append only the missing bike lines, staying within 32 slots. Manual installs can be removed in F10. Never overwrite a Garage to try a preset.

## Try the 3D workbench

Open **showroom/index.html** in Chrome or Edge. Choose a finish and enter up to three digits in **Plate**. Choose **Side → Roll wheels** to inspect the pivot placement. **Wheel groups** highlights the front in cyan and the rear in pink. Drag to orbit and scroll to zoom. Drop a self-contained GLB to review your own geometry locally. The page does not send files anywhere. Closing it stops the viewer.

## For creators

- [Model sources, limits and conversion plan](MODELS.md)
- [Viewer credits and build instructions](showroom/README.md)
- [Vice Visor](https://github.com/jthmz/Vice-Visor) supplies the Garage format. This add-on has no separate updater.
- To verify the installer without changing a real profile, run `.\Test-Emoto.ps1` in PowerShell. To inspect your default profile without writing, run `.\E-Moto.ps1 -Action Status`.

Independent fan project. The vehicle makers and game publisher have no affiliation with this pack.
