# Vice Visor E-Moto Workbench

Inspect a local binary glTF 2.0 model in your browser. The viewer starts empty. You choose the file, and it stays on your device.

## Build the viewer once

With Node.js and npm installed, run these commands in the `showroom` folder. Installing dependencies needs network access unless they're already cached.

```sh
npm ci --ignore-scripts
npm run build
```

Open the generated `index.html` directly in a recent browser with WebGL 2 and import maps. You can move this single HTML file to an offline computer. It contains the viewer, [Three.js r180](https://www.npmjs.com/package/three/v/0.180.0) and its MIT license. The build reads no model files. Keep the generated HTML and your models out of Git.

## Inspect a file

1. Select **Open GLB** or drop one self-contained `.glb` file up to 64 MiB. Use Y-up geometry with embedded textures. Export without Draco, Meshopt or KTX2 compression. External resources are blocked.
2. Drag to rotate the default scene and scroll to zoom. Switch between **Materials** and **Wireframe**. If the file contains animation clips, select one and use **Play**, **Pause** or **Reset pose**.
3. For a bike, label the wheel meshes or their parent groups `FrontWheel` and `RearWheel`. **Wheel groups** highlights the front in cyan and the rear in pink. Enter a target wheelbase in millimeters to estimate a uniform scale from the resting mesh bounds. Check actual pivots and game compatibility separately.
4. Use **Clear** to remove the current model from the viewer. Opening, measuring and clearing a model leave the source file unchanged.

## Check the source

After installing dependencies, run `npm test`. The checks assemble the HTML in memory, link its offline modules, and exercise mesh loading, animation playback and external resource rejection with synthetic data. No model file is required.
