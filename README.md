# Vice Visor E-Moto

**[Download E-Moto ZIP](https://github.com/jthmz/Vice-Visor-EMoto/archive/refs/heads/main.zip)** · [Get Vice Visor](https://github.com/jthmz/Vice-Visor) · [Windows setup](https://github.com/jthmz/Vice-Visor/blob/main/docs/install.md)

Build a custom electric dirt bike in the offline showroom, or bring three matching color schemes to the **Vice Visor Garage** in VODKA. Created by **Joe Martin**.

![Blue and yellow Firefly concept, race number 86, on a generic electric dirt bike in the offline showroom](workbench.png)

## Pick your first ride

Extract the ZIP with **Extract All** and open the **Vice-Visor-EMoto-main** folder. Keep the files and folders together.

| I want to… | Start here |
| --- | --- |
| Try colors and race numbers in 3D | Double-click **showroom → index.html** in the extracted folder. Use a current Chrome or Edge browser with WebGL 2. No game or installer required. |
| Ride the bikes in offline story mode | Set up [Vice Visor 0.3.1](https://github.com/jthmz/Vice-Visor/releases/tag/vice-visor-v0.3.1) with its matching runner, story plugin and ViceHook 0.9.0 on Windows x64. Bring your own game files for story build 1.0.2.1. [Follow the ride guide below](#ride-in-game). |

**What changes in the game?** The pack adds three saved Garage designs using the game's existing Sanchez, Manchez and Enduro. The bikes keep their original engine sounds, gearing and tires. Paint can vary with lighting and the model's available surfaces. Your stock spawns stay the same.

**Looking for the Surrons?** We've ridden the **Light Bee X** and **Ultra Bee** in a separate Windows lab with private models. [See how the in-game fitting bay works](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md). The ZIP includes the Garage presets, a generic electric bike for the showroom and tools for creators who have their own models. It includes neither branded mesh. Showroom paint edits and race numbers stay in the viewer.

## Ride in game

1. Start **Play Vice Visor** once with the default regular profile. Check that **F10 → G** opens Garage. Close the game and launcher normally. The installer leaves Studio and custom profile locations alone.
2. Open **Install.cmd** and read the result. It backs up an existing Garage, preserves its theme and appends only missing presets. You need up to three free slots out of 32. If Windows blocks the script, use the [manual steps](#manual-install).
3. Start regular Play. Stand on foot in a flat, open lot with room in front of your character. Press **F10**, then **G**. From the first Garage row press **Up** to wrap to the last numbered bike. Look for **Sanchez**, **Manchez** and **Enduro**.
4. Select a bike with **Enter / A**. On **Spawn this build**, press **Enter / A** to review placement and once more to confirm. **Esc / B** backs out. Close F10 and walk over to the bike.
5. Press **F9** while riding to check your speed. To start in the seat next time, choose **F10 → Spawn → After spawning a vehicle → Enter vehicle** before picking your bike.

| Showroom finish | Garage row | Paint | Power on spawn |
| --- | --- | --- | --- |
| **Firefly** | Sanchez | Dark Blue / Yellow Bird | Normal 1× for a baseline ride |
| **High Tide** | Manchez | Dark Blue / Harbor Blue | Sport 2× for a stronger launch |
| **Afterglow** | Enduro | Harbor Grey / Pure Violet | Quick 5× for an open stretch |

Power settings request more engine power. Grip, gearing and the surface still limit road speed. Edit a numbered Garage row and choose **Save changes** to keep your own tune or colors.

**Controller tip** · Stable 0.3.1 needs the keyboard **F10** key to open. Use the D-pad to move and the shoulder buttons to change tabs. On newer previews with controller shortcuts, hold **Menu / Options** for 0.6 seconds and press **LT / L2** for Garage.

## Try the showroom

Pick **Firefly**, **High Tide** or **Afterglow**, then type up to three digits in **Plate**. Drag to orbit and scroll to zoom. Try **Side → Roll wheels** to inspect the axle motion. **Wheel groups** marks the front in cyan and the rear in pink. Choose **Stock** to restore the sample's original materials.

Drop a self-contained GLB to review your own geometry locally. The page works offline and keeps files on your device. **Load sample** returns to the color and plate editor. See the [workbench guide and credits](showroom/README.md).

## Remove or switch editions

Close both the game and launcher, then open **Remove.cmd**. The receipt tracks exact lines the installer added. Earlier rows and edited builds stay in the Garage. If the installer flags duplicate rows, remove extra copies yourself in **Garage → numbered bike → Remove from Garage**. Confirm once more. Keeping or removing a saved build leaves the current game world alone.

**Already using the early local preview?** Earlier Firefly and Afterglow presets used Smooth and NOS Burst with experimental parts. They require a matching preview runner and plugin. Stable 0.3.1 can reject the entire Garage if even one unsupported row remains. Install recognizes the original preview variants and skips them. To switch, run **Remove.cmd** before **Install.cmd**. Check edited or manually added preview builds and remove unsupported options with the preview before returning to stable. Stable supports the Coast, Sunset, Lagoon and Midnight themes.

## Manual install

With the game and launcher closed, open `%LOCALAPPDATA%\larp\data\7952987A` in File Explorer. If `settings.ini` is missing, launch regular Play once or check your profile location. Open the `ram-assist` folder, creating it if needed.

- **New Garage** · Copy [presets/garage.txt](presets/garage.txt) into that folder.
- **Existing Garage** · Back up `garage.txt` first. Preserve the header and append only the missing bike lines, one per line, staying within 32 builds. Never overwrite the file to try a preset.
- **Undo** · Remove manually added builds individually in F10. Automatic backups from the installer sit beside the Garage as `garage.txt.*.bak`.

## For creators

### From the studio to the street

| Step | What to check |
| --- | --- |
| [Prepare your mesh in Blender](tools/blender/README.md) | Check the seams and finish. Keep the axle centers, steering pivot and material assignments intact. Work on a copy and save the measurements alongside it. |
| [Build the Electric Division scene](tools/cycles/README.md) | Place both bikes under the same seven lights in Blender. Compare the finishes, inspect the tire shadows and keep a reference render beside the game. |
| [Review the pair in Unreal Engine](tools/unreal/README.md) | Compare proportions and shadows on a common floor. The review scene is optional. Players can run Vice Visor without Unreal Editor. |
| [Make a local bike pack](rig-lab/VVBK.md) | Start with a parked bike. Compare the tire contact, seat and bars to the original motorcycle, then check the rider in a separate test profile. |

Vice Visor draws the in-game model using its own renderer. A change in a studio scene reaches the game only through a compatible bike pack or a renderer change. Keep licensed source models and any derived exports private unless you have permission to distribute them.

### More tools

- Open the workbench and use **Compare wheelbase** to check axle spacing against the Light Bee X and Ultra Bee HP. Both buttons are measuring references. They leave your model unchanged.
- [Size a GLB copy](rig-lab/SIZING.md) or [compare wheel centers with an authorized donor export](rig-lab/README.md). These tools run offline with Node.js. They do not install game models.
- [Prepare a four-part bike](rig-lab/ARTICULATION.md) from a compatible flat export. The frame, steering and two wheels have separate pivots.
- [Pack your own geometry](rig-lab/VVBK.md) for the experimental [Vice Visor fitting bay](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md). We've ridden the Light Bee X on a Sanchez and the Ultra Bee on a Manchez in a separate Windows lab. Fit depends on your geometry. The preset installer includes no model files.
- **Bike CVT** is an optional ride setting in the matching Vice Visor source build. Get on a motorcycle and open **F10 → Vehicle → Bike CVT**. It clears when you get off. The Garage pack stays compatible with the earlier power settings.
- [Model sources, credits and conversion plan](MODELS.md)
- [Garage guide for 0.3.1](https://github.com/jthmz/Vice-Visor/blob/vice-visor-v0.3.1/docs/garage.md)
- Run `.\Test-Emoto.ps1` to exercise the installer on temporary profiles. Run `.\E-Moto.ps1 -Action Status` to count presets in the default profile without writing.

E-Moto has no updater of its own. It includes no game archives, runtime DLLs or story saves. The installer leaves graphics, story money and game files alone.

Independent fan project by Joe Martin. The vehicle makers and game publisher have no affiliation with this pack.
