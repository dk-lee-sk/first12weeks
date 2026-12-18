# 3D models

Generated with Higgsfield (Rodin Gen-2.5 Fast, text to 3D) on 18 Dec 2026, then optimised with
`@gltf-transform/cli` (meshopt compression, WebP textures at 384 px). About 520 kB in total.

| File | Prompt idea |
|---|---|
| crib.glb | white wooden baby crib with a lowered front, oat mattress |
| table.glb | changing table with pad, towels on shelves |
| chair.glb | cream armchair with cushion |
| lamp.glb | table lamp, sage ceramic base, linen shade |
| pillow.glb | soft pillow (a hazard in the crib) |
| bumper.glb | quilted crib bumper (a hazard; recoloured in code to avoid pink) |
| baby.glb | stylised baby in a sage sleepsuit (not used yet; the illustrated sprite is used) |

`build.mjs` inlines the six used models as base64 into `dist/index.html`.

**Licence check needed:** confirm the Higgsfield plan terms allow these outputs in an open-source, public project before release.
