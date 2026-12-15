# Vice Bike Studio

Inspect a Light Bee X and an Ultra Bee under a shared lighting setup. A movable key light casts dynamic shadows onto a slate floor. The softer fill and rim light separate the dark frames from the backdrop. Two additional lights aim at the wall for a coral and ice-blue gradient. Four cameras cover both bikes, each bike alone and a tire-level view.

This content-only Unreal Engine 5 project is for private look development. It contains no bike models, game files or generated Unreal assets. The stage uses static bind poses. The game’s suspension, runtime shader, rider and audio stay in the game.

## Prepare a private copy

Use Python 3.10 or later. Start in this directory. Choose an empty **new directory outside the checkout** for your project. In PowerShell, replace the example input and output folders below with your own.

```powershell
python -B test_stage.py -v
python -B stage.py --models "..\..\..\private\fitted" --out "..\..\..\private\Bike Studio"
```

The input folder needs both `LBX-studio-fit.glb` and `Ultra-studio-fit.glb`. Use the fitted, rigid Blender exports with their original wheel, steering and body assembly labels. They use meters, +Y up and +Z forward. The staging tool checks both files before creating the project. It combines already-positioned primitives into one inspection mesh per bike and keeps each original binary geometry buffer intact. The source files stay in place. Embedded images, external files, transforms and animated rigs are outside this importer’s scope.

The exporter also appends a UV channel for Unreal’s tangent calculation. This gives each connected surface a direction for shading, including narrow parts such as spokes. Separate parts can overlap in UV space. Use a dedicated unwrap if you plan to paint textures or bake a lightmap.

## Try the studio finishes

The default keeps the source materials. Add **`--finishes`** to stage a second copy using the [Cycles palette](../cycles/bee_finish.py). The conversion uses ordinary Python and works without Blender or its `bpy` module. Run this from the same directory as above with a fresh output folder.

```powershell
python -B stage.py --models "..\..\..\private\fitted" --out "..\..\..\private\Studio finishes" --finishes
```

Every mesh node needs a name. The tool reads the names before combining meshes. For example, `Steering_forkUpper_pair` receives honey gold on the Light Bee X and onyx on the Ultra Bee. A pair of wheels can share a spoke finish while keeping the rotor and rubber separate. Unrecognized names receive dark trim. Check the names in your source if a surface looks wrong.

The preset transfers linear base colors, metallic and roughness values, optional clearcoat and lamp colors. It preserves two-sided surfaces. Core glTF emission is capped at 1. The procedural grain, raised ribs, sheen and pearl color shift still need engine materials. The exporter keeps the source geometry buffer intact and records `finish_palette` as `studio` in the private manifest. You can compare the two projects without editing the originals.

## Build the scene

**On Windows**, run `.\Open-BikeStudio.ps1` in the new private folder. It verifies the two meshes and starts the first [Unreal Python import](https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python) in a separate editor process. Once the map and both material reports are present, the script opens the map in the editor. Later runs reopen that take. Use `-NewTake` for another import, or `-CheckOnly` to verify the staged inputs without starting Unreal. The default path is `C:\Program Files\Epic Games\UE_5.9`. Pass `-Engine "D:\Epic Games\UE_5.9"` if the engine is elsewhere.

**To import manually**, follow these steps.

1. Open the new **ViceBikeStudio.uproject** with your installed UE5 editor. Keep the Python, editor scripting and Interchange plugins enabled.
2. Save any open map edits. Use the editor’s **Execute Python Script** action to select **Content/Python/build_bike_stage.py** from the staged project. The script switches to a fresh, numbered map. It leaves previous takes intact.
3. Wait for imports and shader compilation to finish. Open **Content → BeeStudio → Take_001 → TwinFloor** if needed. Look for the corresponding **Private/Take_001.json** beside the staged meshes. It records the verified world dimensions and lowest points in centimeters.
4. In the Outliner, pilot **A · Pair** for a matched view. Use **B** and **C** for paint and frame details. In **D · Ground contact**, check tire contact and shadows under the motor. Toggle **03 · Rim** off to isolate the neutral lighting.

The editor checks the physical bounds against the staged inputs before saving the review. The reference pair is about 188 and 203 cm long. A wrong up axis, a missing wheel or an arbitrary scale should stop the import. If a build fails, check the Output Log and fix the first error. Running the script again creates another take. Unreal’s map creation can leave an incomplete map on a failed run, so use the matching take report to identify a completed pass.

Each bike’s report includes `usable_material_slots`, `distinct_materials` and `source_base_colors`. The color count describes the staged GLB, including the optional palette when selected. Unreal can merge identical materials. The check rejects empty assignments, common engine placeholders and a multicolored model reduced to one material. Inspect the final surfaces visually because the counts alone cannot verify shader appearance or reproduce a procedural Blender material.

## Capture all four views

After the first import, save your work and stop Play In Editor. Use **Execute Python Script** in Unreal to run [Content/Python/capture_bike_stills.py](Content/Python/capture_bike_stills.py) from your **private** project. The script selects the highest numbered take with a saved map and matching report. Keep the original camera and mesh labels.

The script renders **A · Pair**, **B · Light Bee X**, **C · Ultra Bee** and **D · Ground contact** at 2048 × 1152. A small test render sets the exposure for all four shots. A temporary [scene capture](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SceneCaptureComponent2D?application_version=5.7) sees only the bikes, floor and backdrop. Editor icons and windows stay out of the frame. The script leaves the map unsaved.

Look in **Private/Stills** for a fresh folder containing four PNGs and **capture.json**. The report lists each camera, its field of view and the shared exposure. If a viewer shows a transparent PNG, try the JPEG companion when available. A folder without the report indicates an incomplete run. Check the Output Log before retrying.

For an unattended capture, close the editor first. Run this in PowerShell from the staged project, adjusting the engine path if needed.

```powershell
$editor = "$env:ProgramFiles\Epic Games\UE_5.9\Engine\Binaries\Win64\UnrealEditor-Cmd.exe"
$project = (Resolve-Path .\ViceBikeStudio.uproject).Path
$scriptPath = (Resolve-Path .\Content\Python\capture_bike_stills.py).Path.Replace('\', '/')
$options = @(('"' + $project + '"'), ('-ExecutePythonScript="' + $scriptPath + '"'),
             '-RenderOffscreen', '-Unattended', '-NoSplash', '-NoSound', '-NoP4')
Start-Process -FilePath $editor -ArgumentList $options -WindowStyle Hidden -Wait
```

Use a rendering GPU. Leave `-nullrhi` off. For 1080p, set `$env:VV_UE_WIDTH = '1920'` before starting Unreal. The capture accepts widths from 960 through 2048 in multiples of 16. Wider targets can trigger a size warning and a distorted image in unattended mode. To compare finishes under identical exposure, set `$env:VV_UE_BIAS` to the first run’s `exposure_bias` value before launching the second project. Both settings are optional.

## Keep work private

Keep **Private**, **Content**, **Saved** and imported material assets in your personal project. The source template uses a Git allowlist for the scripts, configuration and documentation. Check the creator’s permissions before sharing models, conversions or stills. Credit the original authors with any permitted use. The private test pair used [MAXAPACITY’s original visualization models](../../MODELS.md#models-used-in-the-windows-lab). Joe Martin’s Vice Visor project provides the fit, detailing and studio tools.

The offline tests cover geometry preservation, scale, camera angles, shared exposure, PNG integrity, capture cleanup, input validation and fresh project creation. Run `python -B test_stage.py` from this folder. A working UE5 editor is required to verify the importer, shadows and exported stills.

On Windows with Unreal Engine 5.9.0, the private reference run placed both lowest mesh points at 0 cm. It retained 36 materials on the Light Bee X and 37 on the Ultra Bee, then exported all four views at 2048 × 1152. These counts describe that pair only. Use the studio to check materials and the road test to assess rider fit, steering and moving contact shadows.

Epic documents [Python scripting in the editor](https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python), [GLB support in Interchange](https://dev.epicgames.com/documentation/en-us/unreal-engine/interchange-import-reference-in-unreal-engine) and [the level editor subsystem](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/LevelEditorSubsystem?application_version=5.7).
