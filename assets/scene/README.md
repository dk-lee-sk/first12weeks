# Nursery scene art

`day.webp`, `dusk.webp` and `night.webp` are the illustrated nursery behind the baby. They cross-fade by the in-game hour (`skyMix` in `src/game.js`).

**How they were made:** generated in December 2026 by the project owner with Higgsfield (model GPT Image 2.6). The day picture came from a text prompt. Dusk and night are edits of the day picture, so every object sits in exactly the same place (the game relies on that: the baby sits on the rug, and the sleeping baby lies in the crib with the crib slats redrawn in front of them).

Prompt for the day picture (3:2, no people):

> Flat vector storybook illustration of a cozy empty baby nursery, wide 3:2 view, straight-on, no people, no baby, no text. Warm cream wall with tiny soft dots, light wooden floor. Large window in the upper centre with terracotta curtains showing a pale blue daytime sky and a small yellow sun. A white wooden crib with slats on the right side, empty, with a hanging mobile above it. A small wooden changing table with folded towels and a table lamp on the left. A round cream rug in the centre foreground, empty. Soft rounded shapes, gentle shading, no outlines. Palette: cream, peach, terracotta, sage green, soft blue. Calm, warm, child-friendly.

Dusk and night used the day picture as the reference with: "Edit this exact illustration into DUSK / early evening (or NIGHT time). Keep every object, its position, size, shape and the flat storybook style identical. Change only the lighting…".

**Crib sheet colour:** the generated room has a blue crib sheet. `scripts/make_scene_webp.js` recolours just the mattress to a soft oat (rectangle `CRIB`, rules `SHEET`), so the nursery doesn't read as a boy's or a girl's and the sage sleepsuit stands out on it. If a new picture moves the mattress, move the rectangle.

**Licence:** check the Higgsfield plan terms for commercial and open-source use before redistributing the files outside this project.

**Rebuild the WebP files** from new PNGs named `day.png`, `dusk.png`, `night.png`: `node scripts/make_scene_webp.js <folder>`. If a new picture moves the crib, rug or slats, update the baby positions in `render()` and the `slatClip` rectangles in `index.html`.
