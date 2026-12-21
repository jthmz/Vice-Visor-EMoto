# Optional wheelbase sizing

The sizing tool scales a model you supply and writes a **new GLB** at a chosen nominal wheelbase. The reference sets the hub spacing. You supply the geometry and verify the wheel centers. The separate donor alignment CLI remains read-only.

| Exact reference | Published wheelbase | Metres |
| --- | ---: | ---: |
| **light-bee-x** | [Light Bee X, 49.4 inches](https://sur-ron.co.uk/light-bee-x/) | 1.25476 |
| **ultra-bee-hp** | [Ultra Bee HP MY25, 54.3 inches](https://sur-ron.co.uk/ultra-bee-hp/) | 1.37922 |

Choose the reference explicitly. The tool never guesses a model from a file name. Check the year and trim of your model, particularly for the Ultra Bee HP.

## Check sizing without model files

Run this in PowerShell from the folder containing the scripts, with Node 16 or newer. The test generates simple wheel geometry, checks both references and verifies that animation tracks survive resizing. Its command-line checks create and remove temporary files under the script folder.

```powershell
node .\test-size.cjs
```

## Size your own GLB

Use a model you have permission to adapt. Export one upright, straight bike in a single scene, +Y up, with all textures and buffers embedded. Keep the GLB under 64 MiB. Choose a fresh mapping filename before redirecting output. The initial mapping lists the source nodes and suggestions for front and rear.

```powershell
node .\size-bike.cjs --template .\Bike.glb | Out-File -Encoding utf8 .\Bike-hubs.json
```

Inspect the model visually. In the JSON file, select the actual front and rear wheel nodes, using the [axle mapping guide](README.md). For an independent tire mesh select **bounds**. For an accurately placed axle joint select **origin**. If both wheels and the frame are joined in one mesh with a common origin, first separate the tire meshes or create two proper hub markers in your modeling program. Remove any incorrect optional parts or tire guesses. Preserve the generated source hash and set **verifiedWheelCenters** to **true** only after checking both centres.

```powershell
node .\size-bike.cjs light-bee-x .\Bike.glb .\Bike-sized.glb .\Bike-hubs.json
```

The tool measures centre-to-centre distance in the rest pose. It wraps the original roots in a single uniformly scaled parent, preserving node indices, animation tracks, credits and binary data. The whole scene, including the tire radius, scales by the same factor. It reopens the result in memory and checks the measured distance before exclusively creating the output file. Existing files are never replaced. Inspect the new GLB in your modeling tool before using it for further work. Rest-pose bounds cannot establish real-world identity, handling, steering or rider fit.
