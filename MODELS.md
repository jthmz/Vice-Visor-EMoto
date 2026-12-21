# Electric dirt bike model lab

**Want to ride?** [Vice Visor 0.4.4](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md) includes the converted Light Bee X, Ultra Bee, Volta 72 and Ember MX. Stand on level pavement, then open **F10 → Spawn → E-Moto**. You can ride all four without installing creator tools or supplying a GLB.

**Working on a model?** The current E-Moto ZIP provides render previews, measurements and packing tools. The team keeps the Volta, Solstice and Ember source meshes and their generators separate from this download. Keep original artwork, private working copies and experimental exports out of shared archives. For a new bike, start with the [rig guide](rig-lab/ARTICULATION.md).

## Volta 72

The [Volta 72 workshop](tools/electric/README.md) shows the original battery housing, frame, swingarm, drive, lights and graphics. Its fork and wheel assemblies come from [Dirt Bike v1 by tevy](https://tevy.dev/models/dirt-bike), released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Volta uses rig ID 3 and shares the Sanchez donor with the Light Bee X. The optional [Solstice rally body](tools/electric/solstice/README.md) uses the same slot as Volta. The regular Garage installer leaves both Bee and Volta packs alone.

## Ember MX

[Ember MX](tools/electric/ember/README.md) uses the same CC0 source for its running gear. The electric conversion has an original chassis, a high arched fender and a flatter black saddle. Its own ID 4 reserves a Manchez slot alongside Ultra Bee. We [rode Ember at full length](https://jthmz.github.io/Vice-Visor/street-test/#ember) in a separate Windows lab on VODKA 0.7.6. The [0.4.3 fitting guide](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md#ember-mx-and-full-length-ultra-tests) covers the matching runner, plugin and manual-fit pack.

## Models used in the Windows lab

The Light Bee X and Ultra Bee tests began with the **MAXAPACITY Sur-Ron 3D Model Pack**. Credit to MAXAPACITY for the procedural visualization models. See [MAXAPACITY on YouTube](https://www.youtube.com/@MAXAPACITY) for real-world riding. Joe Martin’s Vice Visor project adds the reduced bike assemblies, fitting, materials and runtime rendering. The original design files stay private. The Windows runner uses converted ride packs. The models listed below are separate research references.

## Download candidates

**Visual reference.** [Sur Ron 2023 Motorcycle by colcrea3d](https://sketchfab.com/3d-models/sur-ron-2023-motorcycle-24f9303aab8843cd97de57b9e983ffb8) has 159,112 faces. [Sketchfab's public record](https://api.sketchfab.com/v3/models/24f9303aab8843cd97de57b9e983ffb8) lists no download or license. Use the viewer to check proportions. Ask the creator for the editable file and permission to adapt and distribute it before including it in a public mod.

| Candidate | Source | What still needs inspection |
| --- | --- | --- |
| Light Bee X | [Ronny by CamGameYT on Sketchfab](https://sketchfab.com/3d-models/ronny-7f491b94e962487eb5e3e26f8d60d529) | Download enabled under Free Standard. Sign in to download. Inspect the wheel groups and simplify its 539,695 faces. Keep marketplace files out of the repository. |
| Light Bee X 2025 | [dragracinggray3 on Meshy](https://www.meshy.ai/posts/surron-light-bee-x-2025-01a2392b-5065-76c1-b958-9fa4a4e3a41a) | Community AI model. Inspect both sides, chain, spoke separation, pivot placement, logos and scale. |
| Ultra Bee | [dbdbdbcs43 on Meshy](https://www.meshy.ai/posts/surron-ultra-bee-01a26924-4fad-7700-9b2d-55916f6712a1) | Community AI model. Verify the larger silhouette, skid plate, battery housing and rear suspension. |
| Light Bee X, alternate | [MakeIt3D community](https://makeit3d.app/m/xlwt7bGEeLYO) | Check the [attribution and noncommercial terms](https://makeit3d.app/terms-of-service) before adapting or distributing. |

[Meshy's download guide](https://www.meshy.ai/free-3d-models) describes the account requirement and free download allowance. A model title alone does not establish the geometry or its suitability for a vehicle. Neither community model is bundled, and no marketplace purchase is required for the showroom.

## Included study

Use [the axle fitting guide](rig-lab/README.md) for a donor comparison or [the sizing guide](rig-lab/SIZING.md) to prepare a separate GLB. Reference lengths come from the [Light Bee X](https://sur-ron.co.uk/light-bee-x/) and [Ultra Bee HP MY25](https://sur-ron.co.uk/ultra-bee-hp/) listings. The workbench can show the approximate scale for either reference. A mesh with merged wheels needs manual work first.

The [CC0 Innerscene model](https://www.innerscene.com/tools/library/3d-parts/lightweight-electric-dirt-bike-19-in-wheels-643a42ca) has 49,000 triangles and labeled wheel assemblies. The original uses the same origin for the frame and wheels. The conversion script preserves their resting positions, creates independent pivots from the tire bounds, and groups the rear sprocket with the rear wheel. It adds a one-second axle animation. Wheel spacing is approximately 1.27 m. The chain, brake calipers, handlebars and fork remain fixed during this test.

The [offline showroom](showroom/README.md) uses this generic Innerscene sample to demonstrate the axle animation, paint and plate editor. The sample has no vehicle handling, rider rig or engine integration.

## How we get from a model to a ride

1. **Inspect the shape.** Check the wheelbase, steering axis, saddle, pegs, grips, tire clearances and chain. Separate merged parts before putting a fork through its full travel.
2. **Build on a known bike.** The [Vice Visor fitting bay](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md#fit-a-bike) places the frame, fork and wheels of a [local pack](rig-lab/VVBK.md) over a Sanchez or Manchez. The game supplies physics, collision and rider animation. [Motor sound settings](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md#motor-sound) apply to the lab. **Whine only** mutes the whole game mix while active, including dialogue and traffic.
3. **Use the correct format.** The fitting bay loads a pack and checksum from its own `e-moto` folder. A raw GLB in `mods` cannot be spawned by name. Editing game archives is a separate approach. [ViceRPF](https://github.com/0x000NULL/vicerpf) lists model conversion as export only. [OpenRage's geometry tools](https://github.com/ragetools/openrage/blob/main/docs/features/GTA_VI_Builds.md) describe limits on bone palettes and vertex data for primitive replacement.
4. **Prove it in a separate test installation.** Compare parked stance, steering and rider contacts, wheel rotation under load, low and high detail, and save/reload. Verify clean removal restores the donor. No engine files have been replaced by this add-on.

## Ideas for riders

**Wheelie school** would show balance angle, time on one wheel and a clean landing. **Trail vs street** would keep a rider's number and colorway while swapping the tire setup. **Crew cards** could share paint, riding tune and a local photo without sharing game files. These are design ideas.
