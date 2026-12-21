# Volta 72

![Volta 72 on a studio floor, with deep teal bodywork, an orange spring and an ivory side plate carrying the number 72](volta-72.png)

*Blender Cycles studio preview. Lighting, clearcoat and seat texture can look different in the game.*

**To ride Volta 72**, open **F10 → Spawn → E-Moto → Volta 72** in [Vice Visor 0.4.4](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md). The Windows runner already includes the converted bike. You can play without a GLB or any of the tools below.

The compact chassis carries a narrow seat about 82 cm above the ground. The wheels and fork move independently of the frame. Look for the exposed coil, chain and battery enclosure in Midnight Atlantic, ivory and tangerine.

See [Solstice](solstice/README.md) for a taller rally silhouette with twin projector lamps, a sunflower battery shell and a raised tail. That optional body uses Volta’s ride slot.

## Make an optional bike pack

The current E-Moto ZIP includes the render, measurements and packing tools. The team keeps the Volta GLB and the script that builds its mesh separately. The packer checks the exact source file against the SHA-256 below. For your own design, follow the [four-part rig guide](../../rig-lab/ARTICULATION.md).

If you already have permission to use the reviewed GLB, keep your original outside the project. In a private working copy, place a copy at `tools/electric/volta-72.glb`. Keep that folder off public remotes and out of shared archives. With **Node 18 or newer**, run these commands in PowerShell from the E-Moto root.

~~~powershell
node .\tools\electric\test-volta.cjs
node .\tools\electric\pack-volta.cjs ..\Volta-parked
~~~

The first command checks the actual mesh, both package modes, all four moving groups and the tread at 32 positions per wheel. The second creates a **parked-only** pack and checksum in a new sibling folder. Keep both files together. The tool refuses to overwrite an existing directory.

For a trial ride in a separate [Windows bike lab](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md), use a matching runner and story plugin with a **Volta 72** entry. Otherwise keep the model in Blender. To request manual fitting, make a fresh output.

~~~powershell
node .\tools\electric\pack-volta.cjs ..\Volta-trial --manual-fit
~~~

With the lab closed, place **only** `volta-72.vvbike` and `volta-72.vvbike.sha256` into that lab’s `e-moto` folder beside the runner. Back up any older Volta pair first. The Garage installer does not copy these files. Volta uses the Sanchez physics donor and its own ID 3. Leave both Bee packs in place with their original filenames.

Check the bike on level pavement before approving a trial. Look for contact under both tires, hands on the grips and boots on the platforms. Turn fully in each direction. Check a slow roll, brake dive and the chain line under acceleration. The four packed groups handle steering and wheel spin. Additional suspension motion depends on the runner. No model-level check certifies the rider animation, shadows or sound. To remove the trial, close the lab and remove only that Volta pair, restoring your backup if needed.

## Recreate the studio preview

The Blender scene uses the reviewed GLB and Volta’s steering and wheel landmarks. With those inputs available and Blender 4.5 on your path, this creates an editable CPU Cycles scene and renders a small draft. Omit `--draft` to save only the scene. Use a new directory for each run.

~~~powershell
blender --background --factory-startup --threads 1 --python-exit-code 1 --python .\tools\electric\studio.py -- .\tools\electric\volta-72.glb ..\Volta-Studio --draft
~~~

In `Volta-72.blend`, spin the **fw** and **rw** empties around local X. Rotate **steer** around local Z to see the fork and front wheel turn together. The two cameras show the drive and chain sides. Keep edits in your own scene.

## Check a local copy

Compare the result with the **Volta GLB** row. The first digest identifies the original running gear from tevy for attribution.

~~~powershell
Get-FileHash .\tools\electric\volta-72.glb -Algorithm SHA256
~~~

| Measurement | Reviewed asset |
| --- | --- |
| Original input SHA-256 | `1d7e3c531acd519281015e17a0408fa7a6f3d7749e7c2367e3016b270c903fbe` |
| Volta GLB SHA-256 | `ec0c0ba1559a680bc1d32bc75f75e348780e2c40c4ade1d578abd0ede9fe80fc` |
| Vertices and triangles | 44,910 and 34,612 |
| Wheelbase and fork rake | 1,260 mm and 27° from vertical |
| Front and rear axle heights | 297.43 mm and 291.43 mm |
| Steering pivot, X Y Z | 0, 852.82, 325.85 mm |

The [ride pack](../../rig-lab/VVBK.md) uses constant colors. The Blender scene adds material detail separately.

## Credit

**Joe Martin and the Vice Visor project** created the Volta conversion, electric bodywork, original race graphics, materials and tooling. Its wheels and fork adapt [Dirt Bike v1 by tevy](https://tevy.dev/models/dirt-bike), designated [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The source’s published license and embedded copyright field agree. That designation applies to tevy’s original contribution. The model contains no proprietary game geometry, private Bee parts or manufacturer marks.
