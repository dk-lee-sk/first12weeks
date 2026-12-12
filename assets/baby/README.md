# Baby pictures

Twelve looks: 4 skin tones (`light`, `tan`, `brown`, `deep`) x 3 amounts of hair (`none`, `some`, `full`). Each file `<skin>-<hair>.webp` is one transparent picture holding 8 expressions in a grid of 4 columns x 2 rows. Every cell is 228 x 300 px, so a sheet is 912 x 600.

| Cell | Expression | When the game shows it |
|---|---|---|
| 0 | calm | nothing needed |
| 1 | smile | playful and content (after the smile is learned), or a "bored" cue |
| 2 | curious | early cue for nappy, gas, purple crying, bath; alert before the smile |
| 3 | hungry | early hunger cue (rooting, tongue out) |
| 4 | yawn | early tiredness cue |
| 5 | fussy | the cue is getting louder |
| 6 | cry | crying |
| 7 | asleep | sleeping (shown small in the crib, behind the slats) |

**How they were made:** December 2026, by the project owner with Higgsfield (model GPT Image 2.6, 3:2, high quality). One sheet was generated from a text prompt; the other 11 are edits of it ("keep everything the same, change only the skin tone and the hair"), so the baby, expressions, swaddle and style match across looks. Hair colour follows the skin tone: light brown for `light`, dark brown for `tan`, black curls for `brown` and `deep`.

Prompt for the first sheet (light skin, a little hair):

> Character expression sheet: ONE cute newborn baby drawn 8 times in a clean grid of 4 columns by 2 rows, each cell the same size, the baby centred in its cell with equal margins, on a plain pure white background. No text, no labels, no borders, no shadows, no props. Style: polished 2D storybook cartoon, soft rounded shapes with gentle shading and a thin soft-brown outline, semi-realistic baby proportions (big round head, chubby cheeks, tiny nose, small ears), warm and friendly. The baby is front-facing from the chest up, wrapped in a soft light-blue swaddle blanket that covers the body and shoulders, only the head showing. Fair skin with rosy cheeks, large dark brown eyes with white highlights, a few soft light-brown wisps of hair on top of the head. Identical baby, same size and same head position in every cell, only the expression changes. Row 1: calm and content; big happy laughing smile; curious and alert with a small round mouth; hungry, mouth open and rooting, tongue visible, eyes looking sideways. Row 2: sleepy yawn; fussy with furrowed brows and a wobbly lip; crying hard with tears; fast asleep with a peaceful tiny smile.

**Rebuild the WebP files:** put the generated PNGs in a folder named `<skin>-<hair>.png` and run `node scripts/make_baby_sheets.js <folder>`. The script removes the white background, cuts the 8 cells and gives every cell the same size and position. If the cell size it prints changes, update `BABY` in `src/game.js`.

**Add a look** (for example another skin tone or a hair colour): generate it as an edit of an existing sheet, add its PNG to that folder, rebuild, then add it to `LOOKS` (and the colours in `SKIN_HEX` / `HAIR_HEX` for the drawn fallback) in `src/game.js`, and extend the list in `tests/baby.spec.js`.

**Offline:** only `light-some.webp` is saved with the app up front. Any other look is saved the first time it is used. If a picture can't load, the game shows a simple drawn baby in the chosen colours.

**Licence:** check the Higgsfield plan terms for commercial and open-source use before redistributing these files outside this project.
