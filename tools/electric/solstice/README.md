# Volta 72 · Solstice

![The Volta 72 Solstice with a tall twin projector, sunset panels and deep tread](solstice.png)

*Blender studio render of the included GLB. Lighting and finishes will look different in a ride.*

Open [solstice.glb](solstice.glb) in Blender. Look straight at the bike for the two stacked projector lamps and the 72 above them. From the side, the six bands of a setting sun are cut into separate pieces over indigo cheeks. The high tail carries two grab rails and a recessed red lamp.

This is an optional rally body for [Volta 72](../README.md). It uses the same **ID 3**, Sanchez donor and `volta-72.vvbike` filename. Keep one appearance per lab. The stock Volta source and both Bee slots stay in place.

## Make a pack

Run these commands from the E-Moto repository root with Node 18 or newer. They use the included GLB offline. Choose a fresh output folder for every pack.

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

To rebuild the mesh from the included Volta source, run the following from the same folder with Python 3.10 or newer. No downloads or extra packages are needed. The packer accepts the reviewed GLB only.

~~~powershell
python -B .\tools\electric\solstice\solstice.py ..\Solstice-source
~~~

**Credit** goes to Joe Martin and the Vice Visor project for Volta’s electric conversion and the Solstice rally kit. The running gear adapts [Dirt Bike v1 by tevy](https://tevy.dev/models/dirt-bike), released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The original attribution and source digest remain inside the GLB.
