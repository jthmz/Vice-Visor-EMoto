# E-Moto axle fit

Already have a reduced model with each mesh assigned to an assembly? [Prepare the frame, steering and wheels separately](ARTICULATION.md).

Compare your own bike with an authorized donor export before adapting its wheels. The offline Node CLI prints a JSON report and never changes either bike. It needs Node.js 16 or newer and no packages. It reads only the local model and optional mapping files specified on the command line. It never fetches external buffers, textures or URIs.

## Try the included study

Run these commands from the folder containing `fit-axles.cjs`. The first two files are the same CC0 Innerscene bike before and after the pivot edit. The expected result is a wheelbase near 1.27 m in each, a scale of 1 and an identity world transform. This comparison checks the math. It supplies no measurements for an in-game bike.

```powershell
node .\fit-axles.cjs ..\showroom\sample.glb ..\showroom\Axle-study.glb
node .\test-fit.cjs
```

## Compare your own models

Choose local glTF 2.0 files in GLB or JSON form up to 64 MiB each. Use a straight, unloaded pose with +Y up, both wheels level and facing forward, and metres as scene units. In PowerShell, the optional redirects below save the report in files you choose. Use new names to avoid overwriting previous work.

```powershell
node .\fit-axles.cjs --template .\bike.glb .\donor.gltf | Out-File -Encoding utf8 .\hubs.json
# Check the node choices in hubs.json, then run the fit.
node .\fit-axles.cjs .\bike.glb .\donor.gltf .\hubs.json | Out-File -Encoding utf8 .\fit.json
```

The template lists candidate scene nodes for each file and locks the mapping to each file's SHA-256. Regenerate the template if a file changes. Review even an automatic match. Node names can be misleading. For every front and rear wheel set these fields.

- **node** accepts an integer glTF node index or a unique exact node name. Replace every null choice.
- **mode** accepts **origin** for an actual hub pivot or bone, or **bounds** for an isolated tire mesh. Bounds use the declared float POSITION minimum and maximum in local space, transformed through the scene hierarchy. Avoid merging a brake disc or a fork into those bounds. A skinned model needs a verified joint origin.
- **tire** optionally identifies a separate rigid tire mesh for a rough vertical radius and pivot check. A centre discrepancy above 10% of the tire's vertical half extent or 2 mm, whichever is larger, stops the fit.
- **parts** optionally lists source mesh nodes that should spin with the wheel. Include the rim, tire, hub, spokes and brake rotor. Keep the fork, caliper and chain out. Put the rear sprocket in the rear list only when it is a separate rigid piece. Each part must belong to just one wheel. Donor parts and candidate lists are informational.

An example using the pivoted study as the source and two hypothetical donor joints follows. Replace the donor names with real nodes from your export. Keep the generated hashes when using the template.

```json
{
  "source": {
    "front": { "node": 31, "mode": "origin", "tire": 17, "parts": [14, 15, 16, 17] },
    "rear": { "node": 32, "mode": "origin", "tire": 25, "parts": [22, 23, 24, 25, 4] }
  },
  "donor": {
    "front": { "node": "wheel_f", "mode": "origin" },
    "rear": { "node": "wheel_r", "mode": "origin" }
  }
}
```

## Read the report

**uniformScale** divides donor hub separation by source hub separation. **sourceWorldToDonorWorld** maps the source rear axle to the donor rear axle, aligns the front axle and uses scene up to resolve roll. All matrices are column-major and multiply column vectors. The fit assumes both sets of axes follow glTF conventions.

Each wheel has its own **sourceNodeToDonorNode** matrix. Use this in a modeling tool to express that mesh in the selected donor node's coordinates. For an independent preview, bake each moving part once with **sourceNodeToScaledHub**, rotate about the resulting hub origin, then apply **rigidHubToDonorWorld**. This last transform contains rotation and translation only. These are two ways to express the same resting placement. Do not apply both.

**centerResidual** checks the alignment arithmetic. Two points can align perfectly even on an unsuitable donor. **approximateGroundGap** appears when both sides have tire bounds. A positive value suggests the scaled tire sits above the donor tire's contact height, while a negative one suggests it extends below. A rotated box can overestimate radius. Verify with actual geometry in a modeling tool.

The CLI reads rest transforms and bounds, skipping vertex data and animations. It cannot verify a mesh, a game's loading format, collision, suspension, rigging, saddle clearance, drivetrain or rider contact. All reports carry **engineReady = false**. This tool never builds or installs a vehicle.
