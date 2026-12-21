# Packing a four-part bike

[pack-bike.cjs](pack-bike.cjs) converts a locally approved split export to one binary mesh and a checksum file for a compatible renderer. The packer never installs files or launches a game. Keep the source, donor export, reports, output and approvals outside public project folders.

**Just riding?** [Vice Visor 0.4.4](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md) includes four converted ride packs. Choose **F10 → Spawn → E-Moto**. The steps below are for creators testing a separate local pack.

## Pick the right mode

Set `VICE_VISOR_BIKE_LAB=1` only for the experimental Vice Visor process. At startup, the runner reads packs from the `e-moto` folder beside the executable. Use a matching runner and plugin in a separate offline installation with separate saves. We’ve ridden both measured manual rigs on Windows. Each new pack still needs its own tests. [Set up and use the in-game fitting bay](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md#fit-a-bike). The regular Garage installer leaves the lab switch alone.

| Mode | Value | What a compatible renderer may do |
| --- | --- | --- |
| parked-only | 0 | Check the stationary silhouette only. Keep the original when riding. |
| aligned | 1 | Use a reviewed donor transform after the hub, road and rider checks pass. A live test is still needed. |
| manual-fit | 2 | Start parked. Offer a visible fitting screen for this spawn. Allow a trial ride only after explicit confirmation. Discard approval with the spawn. |

Modes 0 and 2 always use an identity matrix and a zero donor export digest. A renderer without a manual confirmation flow must keep mode 2 parked. Unknown modes are invalid. A failed alignment cannot silently downgrade to a preview.

## Prepare the inputs

Use Node 18 or newer. Run `node .\test-pack.cjs` for a synthetic conversion and consistency checks. For a private bike, follow [the split and rider guide](ARTICULATION.md). Use a fresh export containing the two steering measurements. Add a top-level `bike` field to rig.json before generating rider reports.

| Bike field | ID | Donor model field | Model hash |
| --- | --- | --- | --- |
| light-bee-x | 1 | sanchez | 0x10D323D555AC74DB |
| ultra-bee | 2 | manchez | 0x502184DCCEADEC47 |
| volta-72 | 3 | sanchez | 0x10D323D555AC74DB |
| ember-mx | 4 | manchez | 0x502184DCCEADEC47 |

The dedicated [Volta 72](../tools/electric/README.md), [Solstice](../tools/electric/solstice/README.md) and [Ember MX](../tools/electric/ember/README.md) packers each check an exact local GLB against a reviewed digest. The current E-Moto ZIP omits those source meshes and their generators. If you have permission to use one of the reviewed inputs, follow its guide in a private working copy. For a custom mesh, use the split export and profile below.

Volta uses its own file and rig ID even though it shares the Sanchez donor with Light Bee X. Solstice uses the Volta filename and slot. Ember needs a runner and plugin that support ID 4. Never rename an Ember pack to replace an Ultra Bee.

For a stationary check, make a private profile like this one. Record the reviewed values as 64 lowercase hex digits. The source digest covers the reduced input GLB before splitting. The rig digest covers the final rig.json bytes.

~~~json
{
  "schema": 1,
  "bike": "light-bee-x",
  "model": "sanchez",
  "mode": "parked-only",
  "sourceSha256": "<reduced GLB digest>",
  "rigSha256": "<rig.json digest>"
}
~~~

~~~powershell
node .\pack-bike.cjs .\parts .\private-profile.json .\new-output
~~~

For checked alignment, add the matching `model` field under `donor` in the mapping before running check-rider.cjs. Validate the donor's identity separately. Review the measured contact points, then set the profile mode to `aligned` and include `donorSha256`, `mappingSha256`, `fitSha256` and `riderSha256` for the exact four reviewed files. Any edits require another review. The packer recalculates both reports from those inputs and rejects mismatches or unresolved warnings.

~~~powershell
node .\pack-bike.cjs .\parts .\approved.json .\new-output .\review .\donor.glb .\mapping.json
~~~

The output folder must be new. The filename is the bike field followed by `.vvbike`. Its companion file appends .sha256 and contains the SHA-256 of the entire binary as 64 lowercase hexadecimal characters followed by one LF. This digest detects accidental corruption. It provides no proof of who created the file.

## Check rear suspension motion

**Baseline only.** The offline check samples the swingarm and wheel-mounted rear guard on the packed frame. It uses the earlier Light Bee footrest adjustment. On the measured rigs, the Vice Visor source build also fits the footrests and supports, reshapes the Light Bee seat and tail, and adjusts the controls in memory. This script does not replay those updates or draw the tire shadows.

Run these commands from `rig-lab` with Node 18 or newer. The first uses synthetic triangles. The second accepts one or both local packs, each beside its matching `.vvbike.sha256` file.

```powershell
node .\test-suspension.cjs
node .\check-suspension.cjs .\light-bee-x.vvbike .\ultra-bee.vvbike
```

[The checker](check-suspension.cjs) supports the measured Light Bee X and Ultra Bee manual fits. It verifies the checksum, profile and all four mesh arrays before replaying 101 suspension positions on the frame. A reversal or collapse to 1% of the original triangle area or less fails the check. The output reports the smallest retained area as a ratio. A value of 0.80 means 80%.

For a recognized rear mudguard, the checker also measures the closest vertex to the tire at 80%, 92%, 100% and 120% rider scale. The guard should follow the axle and clear the full-size tire throughout. This test checks vertices. A long edge can come closer to the tread than either end. Watch the bracket ends at full suspension travel and check the fit again after changing the model.

The check runs locally and writes nothing. A pass covers this suspension calculation only. Follow [the runner tests](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md#offline-verification-for-developers) for the current fit. In the separate lab, compare both grips, feet and seat while moving, then [inspect contact shadows](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md#check-the-finish-and-tire-contact) from both sides on level pavement.

## VVBK0001 bytes

The header is 256 bytes, with little-endian integer and float fields. Positions and pivots use metres, +Z forward, +Y up and −X to rider right. A column-major transform multiplies column vectors. All positions remain local to each part's pivot.

| Offset | Type | Meaning |
| --- | --- | --- |
| 0 | 8 ASCII | VVBK0001 |
| 8 | u32 | Exact total file length |
| 12 | u32 | Bike ID |
| 16 | u64 | Donor model hash |
| 24 | u32 | Total vertex count, up to 65,535 |
| 28 | u32 | Total index count, up to 144,000 |
| 32 | 32 bytes | Raw donor export SHA-256 for mode 1, otherwise zero |
| 64 | 32 bytes | Raw reduced source GLB SHA-256 |
| 96 | 16 × f32 | Source-to-donor fit, applied exactly once |
| 160 | 3 × f32 | Unit steering axis from lower toward upper steering landmark |
| 172 | u32 | Mode |
| 176 | 4 × 20 bytes | Frame, steering, front wheel, rear wheel descriptors |

Each descriptor holds a three-float pivot followed by u32 vertex count and u32 index count. For each wheel, pivot Y is also its unscaled rolling radius. The steering pivot is the midpoint of the two steering landmarks.

The body repeats the descriptor order. Each part has its full vertex array followed immediately by its triangle index array. Each 28-byte vertex holds three f32 positions, three f32 unit-normal components and four unsigned bytes of sRGB red, green, blue and opaque alpha. Colors combine constant linear base and emissive factors, clamp to one and convert to sRGB. The renderer supplies its own highlight. The packer accepts scalar clearcoat and clearcoat roughness in the range 0 to 1, rejects textured coatings and retains the underlying pigment. The format omits separate emission, metallic, roughness and coating parameters. Preserve index winding and convert color to linear once for lighting.

Indices are u16, start from zero independently in each part and must reference that part. There is no padding, including after an odd number of triangles. A reader must support unaligned floats. Reject out-of-range indices, zero or non-unit normals, missing parts, count mismatches and trailing data. The full file length must equal 256 + 28 × total vertices + 2 × total indices. Keep the original bike visible on any failure.
