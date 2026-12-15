# Blender frame repair for Vice Visor E-Moto

Use this when a solid part of your bike catches light on the wrong side or a bright streak crosses a folded frame rail. Blender checks the selected body mesh, turns inside-out triangles outward and separates shading normals across repaired seams. The [existing rig lab](../../rig-lab/ARTICULATION.md) then checks the fit and builds a local `.vvbike` with a matching SHA-256 file.

The tool includes no bikes or donor data. Use a model you own or have permission to adapt. Keep model inputs, project files and generated packs outside the public checkout.

## Try it without a model

Use Node.js 18 or later and a trusted Blender 4.5 LTS executable. The test uses four synthetic parts, including a tetrahedron with one reversed face. It runs Blender in the background with factory settings, auto-execution disabled and one CPU thread. It needs no renderer, GPU, game, add-on or package download.

Run in PowerShell at the E-Moto repository root. Replace the example executable path with yours.

~~~powershell
$blender = (Resolve-Path '.\blender\blender.exe').Path
node .\tools\blender\test-blender.cjs $blender
~~~

A pass covers a reversed seam, a fully inverted solid, repeat conversion, palette isolation, both bike bindings, the packed file and rejected inputs.

## Prepare a bike

1. Follow [Prepare a private copy](../../rig-lab/ARTICULATION.md#prepare-a-private-copy). Start with a reduced, standalone GLB in metres with the required four assembly labels, constant materials and separate packed position, normal and index buffers. A typical textured GLB or raw `.blend` needs preparation first.
2. Inspect the exact source and choose one or more closed, solid `body` nodes. The tool lists zero-based GLB node numbers, their assembly and their names. These numbers can change between exports.
3. Review both hub positions and both steering points. Put them and the original lowercase GLB digest in your private `landmarks.json` as shown in the linked guide. A changed source needs a new review.
4. Run the converter into a fresh directory. The example uses node 0. Substitute the number of your chosen solid.

~~~powershell
$tool = '.\tools\blender\prepare-bike.cjs'
$inputBike = '..\my-model\reduced.glb'
$marks = '..\my-model\landmarks.json'
node $tool --list $inputBike
node $tool $blender $inputBike $marks light-bee-x '..\my-model\review' --repair 0
~~~

Choose `light-bee-x` for the Sanchez or `ultra-bee` for the Manchez. Repeat `--repair INDEX` for additional body solids. The default pack is **parked only**. Inspect the bike before riding. To request the in-game manual fitting screen, repeat the same command with a different output folder and append `--manual-fit`. This never certifies donor alignment. For an aligned pack, do a new [rider and donor review](../../rig-lab/VVBK.md) on the exported parts.

## Optional finishes

Add `--finish INDEX NAME` for each node you want to repaint. For example, `--finish 1 gold` assigns the gold tag to node 1 alone. This does not recolor other meshes that share its previous material. A finish-only conversion skips Blender. Leaving off all finish options preserves every original material.

| Surface | Available finish names |
| --- | --- |
| Wheels | `tread`, `rim`, `wire`, `rotor` |
| Mechanical parts | `frame`, `steel`, `brass`, `alloy`, `chrome`, `gold`, `caliper`, `sleeve` |
| Bodywork | `enamel`, `pearl`, `yellow`, `trim`, `seat`, `rubber` |
| Instruments and lamps | `display`, `smoke`, `led`, `ruby`, `amber` |

The palette supplies constant sRGB color tags. The game uses assembly, local position and color together on supported measured rigs. For example, wires, rotors and alloy hardware share a tag. The renderer distinguishes them by wheel radius. Generic packs can retain plain color shading. Do not move the hub or steering measurements to force a match. Cycles lights, texture nodes and procedural Blender materials do not travel in [VVBK0001](../../rig-lab/VVBK.md#vvbk0001-bytes).

## Review the result

- Open `audit.json` for the input and output hashes, mode, winding counts, added corners and final geometry budget. It is written last. Discard an incomplete output if this file is missing.
- The repaired `bike.glb` and updated `landmarks.json` are a new pair. The tool preserves the original input. The new GLB digest can change even when two versions draw identically.
- The `parts` folder and `profile.json` work with the existing packer. The `pack` folder contains the bike and its `.sha256` sidecar. Keep those together. No game installation is changed.

### Limits

This tool fixes triangle winding and adjusts normals along the repaired faces. If the faces already point outward, the tool leaves their custom normals alone. A report showing zero reversed faces can still leave a shading issue. Inspect custom normals and sharp edges directly in Blender in that case.

Blender only receives vertex, normal and triangle arrays from the selected nodes. For inspection it welds identical positions within each selected node. Each connected shell must be a closed independent solid, with no overlapping panels, zero-area faces, unused vertices or interior cavity shells. The pass treats every shell as outward-facing. Never select intentionally inward surfaces. Open decals and two-sided trim can remain separate and unselected. Fix self-intersections manually.

The exporter duplicates positions at mixed normal seams, preserving the original triangles and overall size. It checks the resulting part bounds, pivots, triangle counts and unit normals. The pack may contain at most 65,535 vertices and 48,000 triangles, including the newly split corners. If the mesh exceeds the limit, reduce unrelated geometry, export again and review the new source. Verify tire contact, rider fit, suspension and shading in the actual game.
