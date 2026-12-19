# First 12 Weeks 3D (prototype)

A first-person version of the same learning loop: clear the crib, pick baby up, carry to the changing mat, change in four steps, carry back, put down on their back. Tickle and play. No fail state; rough handling gets a coaching line.

It shares `../src/content.js` (cards, sources, UK/US tokens) and `../assets/baby/` (illustrated baby, seen from above) with the 2D game, so source lines and wording stay in one place.

```
cd 3d && npm install && npm run build   # writes dist/index.html (single file, about 1.2 MB)
npm run test                            # headless Chromium smoke test (needs a Chromium; set CHROME_PATH if needed)
```
Controls: WASD and mouse (click to lock the pointer), or the on-screen stick and drag-to-look on phones. E or the button to act, T to play. Comfort options: head bob off by default, snap turn.

Handling lines marked "to be confirmed before release" still need a public source (see REVIEW.md).

## v0.2 art upgrade
The room now uses generated 3D models (crib, changing table, armchair, lamp, pillow, bumper) from `models/`, loaded with GLTFLoader and meshopt. The baby is a generated 3D model (lying on its back; eyelids and mouth overlays show sleep and crying; skin tone recoloured from the texture). The illustrated sprite from the 2D game is kept only as a fallback. A soft lamp glows brighter once baby is asleep. See `models/README.md`.
Wall, floor and rug textures come from `textures/` (generated with Higgsfield, 512 px WebP, inlined by `build.mjs`). On phones the options panel collapses behind an "Options" button.
