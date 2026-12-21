# Scouting the next electric dirt bike

**Start with the smaller Stark Varg.** Its reported geometry leaves room for separate wheels, steering and new detail. The Talaria Sting is a good second project if we rebuild the heaviest parts.

To ride an existing bike, use **F10 → Spawn → E-Moto** in [Vice Visor 0.4.4](https://github.com/jthmz/Vice-Visor/blob/main/docs/e-moto.md). The Windows runner includes four converted bikes. The [Volta 72 workshop](../tools/electric/README.md) shows the design and measurements. The team keeps its source mesh and generator separate from the current E-Moto ZIP.

## Five candidates for an artist

Checked December 15, 2026. Each Sketchfab record below had downloads enabled and listed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The counts come from the publisher’s metadata. We have yet to inspect the files, verify the origin of each part or test these bikes in the game.

| Model and uploader | Published | Faces / vertices | First check |
| --- | --- | ---: | --- |
| [Stark Varg](https://sketchfab.com/3d-models/stark-varg-27a2bb8f641c478b81ab37356255d826) by tashatitsworth87 · [record](https://api.sketchfab.com/v3/models/27a2bb8f641c478b81ab37356255d826) | Feb 16, 2025 | 22,696 / 11,532 | Check the rim circles and saddle up close. The 21 materials and zero listed textures make this the simplest finish to try. |
| [Talaria Sting e bike/ e moto](https://sketchfab.com/3d-models/talaria-sting-e-bike-e-moto-cdef74b4658049948b06afdda5ae0638) by rizzidybigmac · [record](https://api.sketchfab.com/v3/models/cdef74b4658049948b06afdda5ae0638) | Aug 12, 2026 | 272,383 / 135,673 | Preserve the battery silhouette and swingarm. Rebuild dense details and convert the three listed textures to solid finishes. |
| [Talaria Sting R MX4](https://sketchfab.com/3d-models/talaria-sting-r-mx4-1e05c173835549cc9f327e04e6762dd4) by nicknothom · [record](https://api.sketchfab.com/v3/models/1e05c173835549cc9f327e04e6762dd4) | Jan 12, 2025 | 1,109,634 / 623,993 | The owner describes a scan of their own bike. Use it to compare proportions after checking scale. The other Sting’s exact variant is unconfirmed. |
| [Stark Varg Mx1](https://sketchfab.com/3d-models/stark-varg-mx1-50bddf268cc74f198e36068cc2e3d71c) by Hari Yojuta (@hariroosi30) · [record](https://api.sketchfab.com/v3/models/50bddf268cc74f198e36068cc2e3d71c) | Jul 3, 2026 | 911,948 / 461,097 | Compare the dirt tires and plastics. A ride version needs a much simpler mesh. |
| [Stark Varg SM](https://sketchfab.com/3d-models/stark-varg-sm-bab4fe6d066342eeb96611f37c616311) by Hari Yojuta (@hariroosi30) · [record](https://api.sketchfab.com/v3/models/bab4fe6d066342eeb96611f37c616311) | Aug 6, 2026 | 1,017,755 / 509,651 | The street option. Check tire diameter and fork clearance independently of the motocross model. |

## From a download to a parked test

1. **Get the file and credit together.** Sign in to Sketchfab and use the download on the model page. Prefer GLB or glTF with its associated files. Those are [platform formats](https://sketchfab.com/developers/download-api), and each listing’s available exports still need checking. Keep a copy of the licence, attribution, date and original file hash outside the repository.
2. **Check authorship.** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode.en) allows adaptation and redistribution with attribution. Keep the creator’s credit, source link, licence and supplied notices. Identify changes and retain earlier modification notes. The licence excludes trademark rights. Check logos and third-party parts separately. Skip game extracts and ask the creator about anything with unclear origins.
3. **Fit the bike.** Work in metres, facing +Z with +Y up. Measure both axles, the steering axis, grips, pegs and seat. Split [frame, steering and two wheels](../rig-lab/ARTICULATION.md). Keep calipers off spinning wheels. Check the final export against **48,000 triangles and 65,535 vertices total** with opaque constant materials. Hard edges can add vertices during export.
4. **Give it its own identity.** The [packer](../rig-lab/VVBK.md) recognizes Light Bee X, Ultra Bee, Volta 72 and [Ember MX](../tools/electric/ember/README.md). Ember is an independent design using tevy’s CC0 running gear. It occupies the fourth slot. A new model needs a compatible runner and plugin. Keep source meshes and trial exports private. Start parked in a separate copy, then check tire contact, steering lock, rider reach, wheel rotation and restoration of the original bike before sharing a ride result.

For a different starting point, [Innerscene’s CC0 electric dirt bike](https://www.innerscene.com/tools/library/3d-parts/lightweight-electric-dirt-bike-19-in-wheels-643a42ca) is available as a GLB. Our [axle study](../MODELS.md#included-study) shows how to turn its wheels around their hubs.
