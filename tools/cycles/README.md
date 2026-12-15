# Electric Division · two-bike Blender studio

Rebuild the reference lighting for a pair of locally fitted electric bikes. A telephoto camera looks across a satin floor. The copper and blue edge lights separate dark frame rails from the backdrop. The neutral overhead light makes it easier to compare the two seats, rotors and tire shoulders.

This is a static reference scene. It uses the same two flat, baked, metric GLBs as the [Unreal review stage](../unreal/README.md). Each bike has a position control. The game handles steering, animation and suspension separately.

## Make a scene

1. Put your authorized **LBX-studio-fit.glb** and **Ultra-studio-fit.glb** in one private folder. Both should have their axes and transforms baked into the geometry. The viewer expects the Y axis up and the axles along X. Use simple opaque geometry with indexed triangles, positions and normals. See the [input checks](../unreal/stage.py).
2. From the E-Moto checkout, run the following with Blender 4.5 in a fresh background session. Point the command to your own models and choose a new output folder outside the checkout.

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/cycles/make_scene.py -- --models ..\fitted --out ..\my-studio
```

3. Open **Electric Division.blend** in the output folder. Press **F12** for the reference render. To compare both bikes under a neutral light, disable the edge and bounce lights numbered 04 through 07 in the Outliner for rendering.

The command keeps imported materials by default. Add **`--finishes`** to the end to try the Vice Visor palette on a new scene. The preset uses [part names](bee_finish.py) to assign finishes such as satin alloy, molded tread, ribbed vinyl and anodized fork tubes. Unrecognized mesh names receive dark plastic. Rename the parts or edit the materials in Blender if a surface looks wrong.

The [Unreal staging tool](../unreal/README.md#try-the-studio-finishes) accepts the same `--finishes` option for constant material properties. It uses the shared palette without starting Blender. Keep the Cycles scene as the reference for procedural surface detail.

The script verifies the triangle counts and places the lowest vertex of each bike within 0.1 mm of the floor. Inspect both tires from the side to catch a misaligned axle. A clean studio pose cannot establish road contact in motion.

Lighting and finish tools by Joe Martin’s Vice Visor project. [Model credits](../../MODELS.md). Keep your source, scene and exported assets outside the public checkout.
