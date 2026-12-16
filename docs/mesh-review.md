# Review the same two bikes in Blender and Unreal

One tire looks high in a screenshot. Is the axle wrong, is the shadow too faint, or did a camera angle hide the contact patch? Start with the **same fitted pair** in two private scenes. Blender gives you individual parts and a close look at the materials. Unreal lets you inspect those shapes under real-time lighting.

This workflow creates **static review scenes**. It leaves Vice Visor, your saves and your installed bikes untouched. The [Garage presets](../README.md) work independently.

## Start with your own files

Use models you own or have permission to adapt. Check [model credits and restrictions](../MODELS.md) before sharing anything. Keep the sources, generated scenes and reports outside the public checkout.

These tools expect two reduced, fitted GLBs. A typical marketplace download will need preparation. Keep your editable originals and work on copies.

| Check | What the two importers expect |
| --- | --- |
| Names | Put `LBX-studio-fit.glb` and `Ultra-studio-fit.glb` together. Each can be up to 32 MiB. |
| Orientation | GLB coordinates in metres, +Y up, +Z forward, axles along X. Bake the placement into the vertices. |
| Assemblies | Give each root mesh node an `extras.assembly` value of `fw`, `rw`, `steer` or `body`. Include all four. |
| Geometry | One indexed triangle primitive per node, tightly packed float32 positions and unit normals, uint16 indices. One embedded buffer. Leave out transforms, skins, animations, images and textures. |

The [four-part guide](../rig-lab/ARTICULATION.md#prepare-a-private-copy) explains which pieces turn with the fork or wheel. Compare the export with the [official glTF coordinate system](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#coordinate-system-and-units). The [studio input checks](../tools/unreal/stage.py) accept a narrower set of files than a general glTF viewer.

## Measure before opening either editor

Run these examples in PowerShell from the E-Moto checkout. Use Python 3.10 or later. Replace the sample folder with your pair.

```powershell
$pair = (Resolve-Path '..\fitted').Path
python -B .\tools\blender\check_pair.py $pair
```

The [read-only preflight](../tools/blender/check_pair.py) prints length, width and height in centimetres, triangle count and a SHA-256 fingerprint for each source. Compare fingerprints whenever two artists review a revision. The four gap readings use **millimetres above the lowest vertex referenced by a triangle**.

* If `fw=13.00` and `rw=0.00`, the front assembly ends 13 mm above the rear one in the exported pose. Inspect the tread, wheel radii and axle positions from the side.
* If both wheels read high, look for a misplaced stand, guard or stray triangle below the tires. Moving the entire bike down would sink that part into the floor.
* Two zeros only say that both assemblies reach the same plane. Check which parts actually touch. Labels alone cannot establish tire contact.

## Build two views of one revision

Use [Blender 4.5 LTS](https://www.blender.org/releases/4-5/) and a local Unreal Engine 5 editor. Run the two reviews in sequence if they share one GPU. Both output folders must be new and outside this repository.

### 1. Inspect the parts in Blender

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python .\tools\cycles\make_scene.py -- --models $pair --out ..\review-blender
```

Open **Electric Division.blend** in the new folder and press **F12**. Zoom into the rims, fork ends, seat edges and motor guard. Check that the tread catches the key light on both sides. For a second look, disable lights 04–07 for rendering in the Outliner. [Blender studio controls](../tools/cycles/README.md)

### 2. Check the same silhouettes in Unreal

```powershell
python -B .\tools\unreal\stage.py --models $pair --out ..\review-unreal
..\review-unreal\Open-BikeStudio.ps1 -CheckOnly
..\review-unreal\Open-BikeStudio.ps1
```

The helper defaults to UE 5.9 on Windows. Pass `-Engine` with the engine installation folder if needed. The first real run uses [Unreal editor Python](https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python) and [Interchange](https://dev.epicgames.com/documentation/en-us/unreal-engine/interchange-import-reference-in-unreal-engine) to create a numbered **TwinFloor** map. A successful take has a matching report in **Private**. Compare its dimensions with the preflight. Unreal uses [centimetres](https://dev.epicgames.com/documentation/en-us/unreal-engine/units-of-measurement-in-unreal-engine) and [Z up](https://dev.epicgames.com/documentation/en-us/unreal-engine/coordinate-system-and-spaces-in-unreal-engine).

Pilot **A · Pair** for scale, **B** and **C** for the individual bikes and **D · Ground contact** for the floor. Hide **03 · Rim** to check whether edge lighting is masking a gap. To capture all four angles at one exposure, follow the [stills guide](../tools/unreal/README.md#capture-all-four-views).

## Compare finishes without losing the originals

First compare the supplied colors. For another pass, add `--finishes` to the Python preflight, Blender scene command and Unreal staging command. Choose new output folders and run the Unreal helper from the new project. The optional [studio palette](../tools/cycles/bee_finish.py) assigns finishes by part name. An unrecognized name gets dark trim.

Check rubber, painted plastic and exposed metal under neutral light before judging the colored rim light. [Epic’s material guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/physically-based-materials-in-unreal-engine) explains why roughness changes the width of the highlight. The staged GLB carries constant surface values. Blender’s procedural grain and pearl effects need their own Unreal material work. The generated UVs support tangent calculation and may overlap. Make a dedicated unwrap before painting textures.

## What still needs a ride

Neither studio sends a mesh to the game. The Unreal map cannot change the donor chassis, rider pose, steering, wheel travel, engine audio or shadows in Vice Visor. A good still can establish scale and highlight fit errors. Use the [rig lab](../rig-lab/ARTICULATION.md) for pivots and wheel motion, then check the actual ride separately. Start with both wheels parked on a flat road. Repeat at full steering lock, under braking and while orbiting the camera.
