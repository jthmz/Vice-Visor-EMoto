# Separate wheel and steering meshes

The converter creates four GLBs and measures their pivots. The [Rust library](renderer.rs) turns a donor bike's motion into four model matrices a renderer can draw together. The game cannot load this directory on its own. Nothing here modifies installed files, Garage presets or handling.

## Why four pieces?

A single rigid replacement can carry the whole bike with the frame. The tires then slide and the handlebars stay straight as the rider turns. A renderer that can draw several instances can instead use one for the frame, one for the fork and bars, and two for the spinning wheels. The front hub and the fork turn together along the head tube. The rear wheel rolls independently.

## Check the tools offline

Use Node 18 or newer and a Rust 2021 toolchain. Run from this directory. Cargo needs serde, serde_json and sha2 for manifest loading. The full suite passes a synthetic bike straight from Node to the Rust loader, without reading private geometry.

~~~powershell
node .\test-split.cjs
cargo test --all-features
~~~

For just the math and draw contract without Cargo packages, use `rustc --edition 2021 --test .\renderer.rs -o .\renderer-tests.exe`, then `.\renderer-tests.exe`. Use a fresh output path. The synthetic tests cover orientation, unequal wheel radii, reverse motion, lean, steering, importer offsets, stale handles and partial drawing failures. They supply no evidence for a particular rider, model or game.

## Prepare a private copy

Use a flat, reduced GLB you have permission to adapt. This converter expects baked rigid geometry, in metres, with the tires touching Y = 0. The bike faces +Z, with +Y up and −X to the rider's right. For the best fit, choose hub centres from the rim geometry. The axle height at rest defines the rolling radius.

- Set the document's top-level extras to include "units" = "m", "forward" = "+Z" and "up" = "+Y".
- Give every root node exactly one mesh with one indexed triangle primitive. Use packed float32 POSITION and NORMAL vectors, uint16 indices, constant materials, and no node transforms, skins, animation or textures. The converter accepts at most 48,000 triangles and 65,535 vertices across all parts.
- Set each node's extras.assembly to body, steer, fw or rw. The fork, bars and front brake caliper belong to steer. The front tire, rim, spokes, hub and rotor belong to fw. Assign the equivalent rear parts and the rear sprocket to rw. Leave the fixed caliper and chain off the wheel.
- Create a local JSON file with your GLB's SHA-256 in lowercase, both hub positions and two points on the steering axis. This illustrative layout is for a synthetic bike.

~~~json
{
  "sourceSha256": "replace-with-the-64-digit-digest-of-this-glb",
  "front": [0, 0.30, 0.65],
  "rear": [0, 0.35, -0.65],
  "steerBottom": [0, 0.70, 0.40],
  "steerTop": [0, 0.90, 0.30]
}
~~~

~~~powershell
node .\split-bike.cjs .\reduced.glb .\landmarks.json .\new-parts
~~~

Use a fresh output directory. A successful export writes frame.glb, steering.glb, front.glb, rear.glb, axles.gltf and finally rig.json. If conversion stops before rig.json appears, treat the export as incomplete. Check the hashes in the manifest before using individual pieces. The converter checks the wheel extents against the nominal radius with a 15 mm tolerance. This detects an incorrect pivot or badly sized part, but cannot distinguish a caliper mistakenly grouped with a rim.

## Calibrate against your donor

The isolated wheels each have a hub at zero. Use axles.gltf to recover the original stance and [check the donor node choices](README.md#compare-your-own-models). It contains two measured landmarks and no visual geometry.

~~~powershell
node .\fit-axles.cjs --template .\new-parts\axles.gltf .\donor.glb | Out-File -Encoding utf8 .\hubs.json
# Review the hub mapping, then calculate the fit.
node .\fit-axles.cjs .\new-parts\axles.gltf .\donor.glb .\hubs.json | Out-File -Encoding utf8 .\fit.json
~~~

Pass the column-major sourceWorldToDonorWorld from fit.json to Placement::calibrated on the donor's world placement. Use its return value as the base for Rig::pose. Both the source and donor world placements assume a +Z-forward, Y-up local glTF basis. Verify tyre contact separately. The two landmarks supply no tire bounds.

## Check hands, feet and seat

Matching hubs can still put a rider above the seat or leave the front tire below the road. Run the synthetic example with a translated scene root first. For a real comparison, use an upright donor export in metres with +Y up, +Z forward and −X on the rider's right. Use the rest pose with the bars straight.

1. Add five marker nodes at the donor's seat, left and right grips and left and right foot pegs. Export before creating the axle template so its digest covers the markers.
2. In the mapping's donor object add groundY for the measured road height in world space. Add a contacts object mapping seat, handLeft, handRight, footLeft and footRight to the five integer node indices. The converter reads world transforms, including parent transforms.
3. In the private rig.json add a contacts object with the same five keys. Each holds a part and local vector. Both hands belong to steering. The seat and feet belong to frame. Measure each contact in metres from its part's pivot.

~~~powershell
node .\test-rider.cjs
node .\check-rider.cjs .\new-parts .\donor.glb .\hubs.json .\new-review
~~~

Review rider.json alongside fit.json. Positive road gaps mean the tire floats. Each deltaMm is the movement from the fitted bike contact to the donor contact in X, Y and Z. Exit 2 flags a warning, a contact over 30 mm off, a road gap over 15 mm in either direction or a scale change over 10%. These are initial visual review thresholds. Exit 1 means the inputs or write failed. Even a clean static comparison needs a rider and suspension check in motion. Nothing is registered, installed or approved automatically.

## Connect a renderer

For a renderer that consumes a compact mesh, [pack an approved bike into VVBK0001](VVBK.md). This path bakes materials and validates all four parts offline. The following alternative uses the split GLBs directly.

### Load once per approved bike and donor combination

1. Confirm the donor model ID and approve SHA-256 values of the donor export, rig.json and fit.json separately from the files being loaded. Store these in the host's local profile. The library does not guess IDs from filenames or automatically replace traffic.
2. Pass these values and the actual bytes of the two JSON files and four meshes to [metadata::load](metadata.rs). Rig and fit must agree on the hash of axles.gltf. Both fitted hubs must be within 0.1 mm per axis of their specified centres. All four mesh hashes must match. The host's uploader then decodes each GLB with external loads disabled. Return an owning handle for each mesh so a failed upload releases earlier ones. For a renderer with its own validated assets, `Asset::from_trusted_handles` accepts four distinct handles instead.
3. Use `ImportOrigin::Pivot` for raw vertex positions. Use `CenteredAndGrounded` only for importers that centre and ground each part independently without scaling it. This restores each rotated offset so a wheel spins about its axle. The [reference importer](https://github.com/viper-mods/mod-model-replacement/blob/aeaadba403634827520358d3eea94339d3662c5e/src/fallback_raster.rs#L158-L205) also rescales unusually short or tall meshes. Review those separately.

### Bind only the bike the player chose

Call `asset.bind(donor)` with a confirmed, nonzero model ID, entity ID and fresh spawn generation. Keep one binding per bike, even when two share the same mesh resources. Discard it when the bike despawns or the scene reloads. A reused entity ID with a different generation cannot take over the old binding.

### Draw once per bike per frame

The host supplies the donor's world pose in the export basis, a sequence number, steering radians (positive left) and signed wheel phases. If phases are unavailable, use `Wheels::Travel` for a single step of rolling distance in metres. Use measured angles during slip or jumps, and `Wheels::Reset` after a teleport. The library applies calibration once, rotates the fork about the inclined steering axis and spins each wheel separately.

For a draw list with copyable mesh IDs, one integration would use this pattern. The live identity lookup, residency check and draw functions belong to the host.

~~~rust
let mut slot = Slot::new(frame);
let outcome = bike.submit(frame, telemetry, &mut slot);
match slot.finish(live_frame(), |mesh| is_resident(mesh)) {
    Some(parts) if reserve_four_draws() => draw_together(parts),
    _ => draw_original(),
}
~~~

Use a fresh slot for each bike on each frame. Keep the resulting draw choice for every pass on that frame. Each instance carries a GLB-to-world column-major matrix and mesh ID in frame, steering, front and rear order. If the donor disappears before submission, drop the draw. If a mesh or sample is missing, keep the original. A renderer using resource reservations can implement `Renderer` directly. Stage commands privately and apply the replacement for one frame only after all four succeed. The [test cases](renderer_tests.rs) exercise both paths. No permanent hide flag is needed.

## What still needs a game host

The standalone library above needs a host to supply live poses and draw calls. The [Vice Visor bike lab](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md) uses its own renderer and [VVBK packs](VVBK.md). We’ve ridden both measured rigs on Windows. The original motorcycles supply physics, collision and rider animation. The lab runs without VIper.

The [VIper 0.3.10 vehicle rule](https://github.com/viper-community/viper/blob/v0.3.10/crates/viper/src/replace.rs) handles a rigid asset. Its mesh pool chooses one alternative. A renderer supporting [multiple scene instances](https://github.com/viper-community/viper/blob/v0.3.10/crates/viper/src/scene3d.rs) is a possible integration route. Availability in VODKA needs separate verification. No adapter is active here. Suspension travel, contact with the road, rider animation, collisions, level-of-detail changes and save/reload behaviour still require a real donor and isolated live testing.
