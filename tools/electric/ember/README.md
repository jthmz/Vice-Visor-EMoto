# Ember MX · 11

![Ember MX from both sides, then from ahead and behind. A broad scarlet fender arches over the tread. The electric drive sits low under a black saddle.](angles.png)

*Four views of the included model under simple inspection lights. No in-game footage.*

**[Open the Ember MX model](ember-mx.glb)** in Blender or a glTF 2.0 viewer. Follow the red ridge from the tail into the saddle, then look under the folded shrouds for three intake vanes on each side. The battery cover has 77 recessed hexagonal pockets with bevels that catch the light. The shorter bank clears the motor cover. The fork turns as one assembly. Each wheel rolls around its own axle.

Ember is a standalone model. The packer reserves **ID 4** and the filename **ember-mx.vvbike**. For ride tests use a matching [Vice Visor Windows runner and story plugin](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md) that supports this model revision. Ember and Ultra Bee share Manchez physics but use different slots. Keep each model under its own name. The Garage installer leaves these files alone.

## Inspect or pack it offline

Run these commands from the repository root with Node 18 or newer. The test reads the included GLB and checks both package modes in memory. Choose a new directory for each output.

~~~powershell
node .\tools\electric\ember\test.cjs
node .\tools\electric\ember\pack.cjs ..\Ember-parked
~~~

The default package is parked-only. For a ride trial, prepare the manual-fit variant in another folder.

~~~powershell
node .\tools\electric\ember\pack.cjs ..\Ember-trial --manual-fit
~~~

Each folder holds the model pack and a matching SHA-256 file. Keep the pair together. Neither command installs anything. Before any ride, check both tires against the road, the rider’s hands and boots, and the fender at full steering lock.

## How big is it?

These measurements are from the unscaled source mesh. A runner can fit the model to a seated rider, so rendered dimensions may differ.

| Measurement | Source |
| --- | --- |
| Length × width × height | 2,173 × 821 × 1,274 mm |
| Axle spacing | 1,487 mm |
| Saddle reference / skid plate | 960 / 339 mm above the nominal floor |
| Front / rear rolling radius | 347 / 340 mm |
| Steering axis | 27° from vertical |

The four assemblies have 63,160 vertices and 41,782 triangles. The tests cover the [axle and steering pivots](landmarks.json), all 12,812 source wheel triangles, tread at 64 angles per wheel, and sampled clearance at 0, 75 and 150 mm of upward travel. The body check includes 13 steering angles. Across those samples the shrouds clear the estimated fork tube envelope by at least 14 mm. The tests also compare the geometry of the steering assembly, wheels, pegs, swingarms and shock to the previous ride pack.

[See the earlier in-game ride and side view](https://jthmz.github.io/Vice-Visor/street-test/#ember). The VODKA 0.7.6 footage shows the previous bodywork at 100% length on level pavement. The redesigned shell still needs a ride check for full steering lock, suspension travel and rider clearance.

## Rebuild the mesh

Use Python 3.10 or newer and the [original tevy Dirt Bike v1 LOD0 GLB](https://tevy.dev/models/dirt-bike/v1/lod0.glb). Save that input outside this checkout. The generator checks its SHA-256 against [the reviewed source](../tevy.py) before reading the mesh. It uses the Python standard library and this project's mesh tools. It makes a fresh output directory and never downloads assets.

~~~powershell
python -B .\tools\electric\ember\ember.py ..\lod0.glb ..\Ember-source
Get-FileHash -Algorithm SHA256 ..\Ember-source\ember-mx.glb
~~~

The included packer checks the GLB against the [published hash](landmarks.json). Keep experimental edits and their measurements separate.

## Credit

Joe Martin and Vice Visor contributors created the electric conversion and number 11 bodywork. The wheel assemblies, fork and handlebars adapt [Dirt Bike v1 by tevy](https://tevy.dev/models/dirt-bike), released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). See the [source credits and digest](CREDITS.txt).

The [Stark VARG MX 1.2](https://starkfuture.com/products/stark-varg) inspired the cooling pattern and continuous upper profile. We compared the [MX dimension sheet](https://sama.nu/app/uploads/2024/10/varg-12-specsheetv.pdf) with the existing Ember geometry and kept Ember’s axle spacing and rider fit. Ember MX is an independent interpretation with its own artwork. Stark Future has no affiliation with this project.
