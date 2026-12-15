# Vice Visor E-Moto Workbench

Open **index.html** directly in a recent browser with WebGL 2 and import maps. The HTML contains the viewer, Three.js, its license, and the sample. No server is needed.

Select **Firefly**, **High Tide** or **Afterglow** and type a race number to preview both side plates and the front plate. **Stock** restores the original materials. Choose **Side → Roll wheels** to inspect the axle test. The chain stays fixed. The paint and number controls only appear for the built-in sample.

Drop a self-contained GLB up to 64 MiB. Export without Draco, Meshopt or KTX2 compression. Keep the model Y-up. Outside files are blocked. The workbench examines the default scene and leaves your source and game files alone. Side and front views follow the wheel labels when possible. Wheel spacing is an estimate based on mesh bounds. The viewer can't certify pivots, collision geometry or in-game compatibility.

## Credits

- [Lightweight electric dirt bike, 19 in wheels](https://www.innerscene.com/tools/library/3d-parts/lightweight-electric-dirt-bike-19-in-wheels-643a42ca) by Innerscene Corp, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Generic geometry study. The SHA-256 is checked in test.cjs.
- [Three.js r180](https://www.npmjs.com/package/three/v/0.180.0) by the three.js authors. The MIT license is embedded in index.html. The bundling script adjusts relative module names for offline use.

## Rebuild

Use Node.js and run `npm ci --ignore-scripts`, then `npm run build` and `npm test` in this folder. The build validates the original GLB, centers the axles and embeds the converted model. The tests load the result with GLTFLoader, sample a quarter turn on both wheels, check their centers and spacing, and reject external resources.
