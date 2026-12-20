# Vice Visor E-Moto

**[Get Vice Visor for Windows](https://github.com/jthmz/Vice-Visor/releases/latest)** · [Windows setup](https://github.com/jthmz/Vice-Visor/blob/main/docs/install.md) · [Rider site](https://vice-visor.lovable.app/#emoto) · [Download E-Moto creator ZIP](https://github.com/jthmz/Vice-Visor-EMoto/archive/refs/heads/main.zip)

**Want to ride?** The stable Vice Visor **0.4.4** release runs on VODKA **0.7.6** and includes the Light Bee X, Ultra Bee, Volta 72 and Ember MX. Open **F10 → Spawn → E-Moto**, pick a bike and choose **Spawn parked → Ride this bike → Confirm & mount**. [Read the ride guide](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md#ride-in-regular-play-or-mandy-mode).

**Want to build?** This repository’s optional creator ZIP includes three Garage presets for stock motorcycles, model tools and an offline showroom. You can ride all four electric bikes without installing the ZIP.

## MAXAPACITY ride films

Joe Martin ([@MAXAPACITY](https://www.youtube.com/@MAXAPACITY)) recorded these clips in an offline Windows PC test build using **VODKA 0.8.1**. Speeds are in-game readings with ride assists enabled. There is no PS5 build.

| Film | What to watch for | Watch |
| --- | --- | --- |
| **Unpause** · Light Bee X | The 120 mph approach and a Photo Mode freeze above traffic | [YouTube Shorts](https://www.youtube.com/shorts/NvI_h4C1lz0) · [TikTok](https://www.tiktok.com/@maxapacitybikes/video/7721497431963110687) |
| **Triple Digits** · Ember MX | At 0:07 the F9 speed display reads 101 mph | [YouTube Shorts](https://www.youtube.com/shorts/IPufJJGM95w) · [TikTok](https://www.tiktok.com/@maxapacitybikes/video/7721497651203673375) |

Earlier films include [Air Time](https://www.youtube.com/shorts/grKYwk7t_2Y) on the Light Bee X and [High Voltage](https://www.youtube.com/shorts/slzFj2wUQUk) with the Ultra Bee and Ember MX.

Ember MX is an original design inspired by the Stark VARG. This independent project has no manufacturer endorsement.

## Pick your first ride

![Blue and yellow Firefly concept, race number 86, on a generic electric dirt bike in the offline showroom](workbench.png)

For the presets and creator tools, choose **Extract All** on the creator ZIP and open the **Vice-Visor-EMoto-main** folder. Keep the files and folders together.

| I want to… | Start here |
| --- | --- |
| Try colors and race numbers in 3D | Double-click **showroom → index.html** in the extracted folder. Use a current Chrome or Edge browser with WebGL 2. No game or installer required. |
| Ride the Garage presets in offline story mode | Get the [latest signed Vice Visor release](https://github.com/jthmz/Vice-Visor/releases/latest) for Windows x64. Follow [Windows setup](https://github.com/jthmz/Vice-Visor/blob/main/docs/install.md) for the matching runner, story plugin and separate ViceHook 0.9.0 runtime. Bring your own game files for story build 1.0.2.1. [Install the presets below](#ride-in-game). |
| Fit my own 3D model | Start with [the creator tools](#for-creators). A rideable model needs its own compatible pack and a separate [Windows bike lab](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md). |
| Inspect or pack the Volta 72 | [Open the Volta workshop](tools/electric/README.md). The model and tools are included. The optional pack needs a bike lab with a dedicated Volta slot. |
| Swap the Volta for a rally build | [Volta 72 Solstice](tools/electric/solstice/README.md) adds twin lamps, a raised tail and sunset battery panels. It uses the same Volta slot. |
| Inspect a full-size motocross bike | [Ember MX](tools/electric/ember/README.md) includes an original scarlet race body and a 1,487 mm wheelbase. Open the GLB or [review the in-game fit tests](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md#ember-mx-and-full-length-ultra-tests). |
| Compare a model in Blender and Unreal | [Measure wheel contact and check the materials](docs/mesh-review.md) before fitting a rider. |
| See what might join the garage | [Review five Stark and Talaria candidates](docs/model-scout.md), including creator credits and the work each still needs. |

**What changes in the game?** The pack adds three saved Garage designs using the game's existing Sanchez, Manchez and Enduro. The bikes keep their original engine sounds, gearing and tires. Paint can vary with lighting and the model's available surfaces. Your stock spawns stay the same.

**Looking for the Surrons?** [Compare the Light Bee X and Ultra Bee in game](https://jthmz.github.io/Vice-Visor/street-test/#bees) or [rotate the upcoming models in the studio preview](https://jthmz.github.io/Vice-Visor/bee-showroom/). The original MAXAPACITY design files stay private. The showroom’s paint and race numbers stay in the viewer.

## Ride in game

These steps install the three Garage presets. For the four electric bikes, use **F10 → Spawn → E-Moto**.

1. Start **Play Vice Visor** once with the default regular profile. Check that **F10 → G** opens Garage. Close the game and launcher normally. The installer leaves Studio and custom profile locations alone.
2. Open **Install.cmd** and read the result. It backs up an existing Garage, preserves its theme and appends only missing presets. You need up to three free slots out of 32. If Windows blocks the script, use the [manual steps](#manual-install).
3. Start **Play Vice Visor** and stand in a flat, open lot. Press **F10**, then **G**. On **0.4.0 or later**, you can also hold **Menu / Options** for 0.6 seconds, release, then press **LT / L2**. Look for the numbered **Sanchez**, **Manchez** and **Enduro** rows in Garage.
4. Choose a numbered bike with **Enter / A / Cross**. Select **Spawn this build** to review placement. Confirm again to spawn. **Esc / B / Circle** backs out. Close the menu and walk over to your bike.
5. Press **F9** while riding to check your speed. To start in the seat next time, choose **F10 → Spawn → After spawning a vehicle → Enter vehicle** before picking your bike.

| Showroom finish | Garage row | Paint | Power on spawn |
| --- | --- | --- | --- |
| **Firefly** | Sanchez | Dark Blue / Yellow Bird | Normal 1× for a baseline ride |
| **High Tide** | Manchez | Dark Blue / Harbor Blue | Sport 2× for a stronger launch |
| **Afterglow** | Enduro | Harbor Grey / Pure Violet | Quick 5× for an open stretch |

Power settings request more engine power. Grip, gearing and the surface still limit road speed. Edit a numbered Garage row and choose **Save changes** to keep your own tune or colors.

**Want street tires?** Starting with **0.4.0**, open **Garage → Movie bikes** for the three supermotos. Those are separate builds with Sport 2× and an experimental street tire request. The game can keep the stock tread. [Compare builds in the Garage guide](https://github.com/jthmz/Vice-Visor/blob/main/docs/garage.md#movie-cars-and-night-rides).

## Try the showroom

Pick **Firefly**, **High Tide** or **Afterglow**, then type up to three digits in **Plate**. Drag to orbit and scroll to zoom. Try **Side → Roll wheels** to inspect the axle motion. **Wheel groups** marks the front in cyan and the rear in pink. Choose **Stock** to restore the sample's original materials.

Drop a self-contained GLB to review your own geometry locally. The page works offline and keeps files on your device. **Load sample** returns to the color and plate editor. See the [workbench guide and credits](showroom/README.md).

## Remove or switch editions

Close both the game and launcher, then open **Remove.cmd**. The receipt tracks exact lines the installer added. Earlier rows and edited builds stay in the Garage. If the installer flags duplicate rows, remove extra copies yourself in **Garage → numbered bike → Remove from Garage**. Confirm once more. Keeping or removing a saved build leaves the current game world alone.

**Already have the earlier Firefly or Afterglow?** Vice Visor supports those Smooth and NOS Burst tunes from **0.4.0** onward. You can keep them. The installer recognizes the original variants and skips duplicates. It also preserves your Garage theme, including Carbon, Ocean Drive and Contrast.

**Still on 0.3.1?** Use **F10** on the keyboard to open the menu. This version reads the three presets in the ZIP, but one unsupported tune, part or theme can prevent the entire Garage from loading. [Update Vice Visor](https://github.com/jthmz/Vice-Visor/blob/main/docs/install.md) before opening a newer Garage. If you need to go back to 0.3.1, back up your Garage first. In a compatible version, switch to Coast, Sunset, Lagoon or Midnight and remove unsupported builds. To replace the original installer-owned variants with the three 0.3.1-compatible presets, run **Remove.cmd** and then **Install.cmd** with the game and launcher closed.

## Manual install

With the game and launcher closed, open `%LOCALAPPDATA%\larp\data\7952987A` in File Explorer. If `settings.ini` is missing, launch regular Play once or check your profile location. Open the `ram-assist` folder, creating it if needed.

- **New Garage** · Copy [presets/garage.txt](presets/garage.txt) into that folder.
- **Existing Garage** · Back up `garage.txt` first. Preserve the header and append only the missing bike lines, one per line, staying within 32 builds. Never overwrite the file to try a preset.
- **Undo** · Remove manually added builds individually in F10. Automatic backups from the installer sit beside the Garage as `garage.txt.*.bak`.

## For creators

### Volta 72

![Volta 72 studio render showing a teal battery fairing with an orange flash, ivory race plates and laced wheels](tools/electric/volta-72.png)

The **Volta 72** is our compact electric dirt bike. Look closely at the battery enclosure, exposed coil, two-tone rims and twin LED headlight. Its wheels and fork use [tevy’s CC0 Dirt Bike](https://tevy.dev/models/dirt-bike) as a starting point. The [workshop](tools/electric/README.md) includes the finished GLB, a Blender scene builder and an optional pack for a compatible lab. Installing the three Garage presets leaves this model alone.

### Ember MX · 11

[![Two side views and two three-quarter views of the scarlet Ember MX with a broad arched front fender, black saddle and bronze chain](tools/electric/ember/angles.png)](tools/electric/ember/README.md)

The [Ember workshop](tools/electric/ember/README.md) includes the model, its generator and two offline pack modes. The images above are geometry previews. [See the in-game ride and forecourt photos](https://jthmz.github.io/Vice-Visor/street-test/#ember). We tested the full-length Ember MX on level ground in a separate Windows lab using VODKA 0.7.6. The Garage installer leaves Ember, Volta and both Bee slots alone.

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
- [Bike CVT](https://github.com/jthmz/Vice-Visor/blob/main/docs/garage.md#bike-cvt) is an optional ride assist in matching source builds after 0.4.0. Mount the bike and open **F10 → Vehicle → Bike CVT**. The assist ends when you get off. A saved Garage build retains its underlying power tune.
- [Model sources, credits and conversion plan](MODELS.md)
- [Garage, controller shortcuts and saved builds](https://github.com/jthmz/Vice-Visor/blob/main/docs/garage.md) · [Review a recorded lab ride](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md#review-a-recorded-ride)
- Run `.\Test-Emoto.ps1` to exercise the installer on temporary profiles. Run `.\E-Moto.ps1 -Action Status` to count presets in the default profile without writing.
- From the project root, run `node --experimental-vm-modules showroom/test.cjs` to verify the sample model and offline imports. This check needs no game or GPU.

E-Moto has no updater of its own. It includes no game archives, runtime DLLs or story saves. The installer leaves graphics, story money and game files alone.

Independent fan project by Joe Martin. The vehicle makers and game publisher have no affiliation with this pack.
