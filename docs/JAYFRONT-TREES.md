# JAYFRONT trees in Willow Park

The user's request on 16 October 2026 was to take the trees from their existing
JAYFRONT project. The source is
`D:/code/PROJECTS/making_games/game1/src/game/environment.ts`, inspected read-only.
`docs/images/forest-route.png` and `src/game/campaignMap.ts` were also inspected
to distinguish the gameplay forest from the campaign map's separate canopy.

`client/jayfront-vegetation.js` reuses the gameplay forest construction: the
deterministic 256 × 256 leaf painting, 36 intersecting leaf cluster cards,
256 × 512 bark grain, seven branched limbs, crossed-plane pines and gentle wind
shader. It replaces the earlier smooth sphere crowns and stacked poplar lobes.
These are textured 3D tree clusters with depth, rather than a full-screen image.

`createJayfrontForest({ wind, terrainHeight })` returns a composed group and its
232-tree budget. It imports the shared cottage/barn placements from
`client/countryside-layout.js` and contains four distinct tree profiles:

| Species | Count | Shape and placement |
| --- | ---: | --- |
| Oak | 88 | Broad, spreading crowns; 12 larger near-course trees frame the paddock and rails. Other trees form loose groves. |
| Birch | 64 | Slim, taller crowns and white bark with dark horizontal marks; grouped in eight light groves. |
| Pine | 56 | Taller crossed-plane conifers in seven groups on outer slopes. |
| Orchard | 24 | Short trunks and compact crowns in two deliberate three-by-four plantings beside village cottages. |

The horror forest's dark palette is adapted to daylight: painted oak leaves use
34–64% HSL lightness, birch 40–70%, orchard 37–67% and pines 32–57%. Near-white
material tints, light instance variation and small ambient emissive fills keep
the painted leaf detail readable. Seeded texture detail, leaf-card construction,
branching and wind remain derived from the real JAYFRONT source.

Placement is deterministic and bounded. It reserves house, barn and fence
clearances, separates trunks, conforms each instance to the supplied terrain
height and keeps the near-course grove locations deliberate. A finite outer-field
fallback handles rejected random grove positions without an unbounded loop.

The module keeps material and geometry sharing. Seven instanced batches before
spatial subdivision contain 45,456 triangles in total at their nearest detail.
The existing 80 m instancing sections, shadow budget and adaptive resolution
remain in use. Oak crowns use 36 cards nearby and 18 beyond the world renderer's
LOD threshold; birch and orchard crowns use 24/12. Animation updates one shared
wind uniform, without rewriting instance transforms each frame.

The source verification generated all 232 placements, checked finite geometry
bounds and found zero house/barn/fence clearance failures. Its machine-readable
evidence is in `work/art/countryside/vegetation-metrics.json`. The integrated
`countryside-v2` home and live six-rider race were inspected in the local and
public browser on 16 October. The mixed tree silhouettes, coherent meadow/turf,
flowers and village were visible with the character asset ready. Callback
throttling limited the new scene's timing sample; this is not a 60 FPS claim.
See [verification](VERIFICATION.md) for the measurement scope.

No third-party tree model or downloaded texture was copied. In particular,
JAYFRONT's separate CC BY Acacia GLB and its bark texture are not distributed by
this adaptation. The reused procedural source belongs to the user's JAYFRONT
project, whose source comments credit its earlier adaptation from their UNLOCKED
Journey/VegetationMaterial/CountryGround work.

The multiplayer protocol, typing capture, characters, horse rig and website
layout are unaffected by this environment change. A fresh game preview must
show `data-tree-source="jayfront"` and `data-tree-instances="232"` on its canvas.
