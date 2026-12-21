# Volta 72 · Solstice

![The Volta 72 Solstice with a tall twin projector, sunset panels and deep tread](solstice.png)

*Blender studio render. Lighting and finishes can look different in a ride.*

Look for two stacked projector lamps and the 72 above them. From the side, six bands of a setting sun sit over indigo panels. The high tail carries two grab rails and a recessed red lamp.

Solstice is an optional rally body for [Volta 72](../README.md). Vice Visor 0.4.4 ships with the standard Volta body. Both appearances use the same **ID 3**, Sanchez donor and `volta-72.vvbike` filename. Keep one appearance per lab.

## Make a pack

The current E-Moto ZIP includes the render and packing tools. The team keeps the GLBs and mesh generators separately. If you have permission to use the reviewed files, keep the originals outside the project. Use a private working copy and keep it out of shared archives and public repositories.

- The packer reads `tools/electric/solstice/solstice.glb` and checks the exact source hash.
- The comparison test also reads `tools/electric/volta-72.glb` to check the parts shared with the standard body.

With both local copies in place, run these commands from the E-Moto root with Node 18 or newer. Choose a fresh output folder outside the project for every pack.

~~~powershell
node .\tools\electric\solstice\test.cjs
node .\tools\electric\solstice\pack.cjs ..\Solstice-parked
~~~

The default pack is for parked checks. To prepare a separate ride trial for a compatible [Windows bike lab](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md), run the following command.

~~~powershell
node .\tools\electric\solstice\pack.cjs ..\Solstice-trial --manual-fit
~~~

The packer writes only the model and its SHA-256 file. Keep the pair together. With the lab closed, use a separate test copy whose `e-moto` folder has no Volta pair. Copy both files there and select **Volta 72**. Keep your original lab unchanged for comparison. Check the tower at full steering lock, the rider’s hands and boots, and the rear wheel under compression before trying a faster run.

## What was checked

The model has 49,003 vertices and 36,504 triangles across the frame, steering assembly and two independently rolling wheels. The test compares the retained parts to Volta, including both wheels, cockpit controls, saddle and footrests. It checks the packed slot and pivots and samples tire clearance with the frame at 80% and 150 mm of travel. Animation, lighting and actual handling still need an in-game check.

For your own rally design, measure fresh landmarks and follow the [four-part rig guide](../../../rig-lab/ARTICULATION.md).

**Credit** goes to Joe Martin and the Vice Visor project for Volta’s electric conversion and the Solstice rally kit. The running gear adapts [Dirt Bike v1 by tevy](https://tevy.dev/models/dirt-bike), released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The original attribution and source digest remain inside the GLB.
