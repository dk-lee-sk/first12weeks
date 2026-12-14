# Baby pictures

Twelve looks: 4 skin tones (`light`, `tan`, `brown`, `deep`) x 3 amounts of hair (`none`, `some`, `full`). Each file `<skin>-<hair>.webp` is one transparent picture holding 8 expressions in a grid of 4 columns x 2 rows. Every cell shows the whole baby (head to feet, lying on its back, in a sage-green sleepsuit) and is 239 x 360 px, so a sheet is 956 x 720.

| Cell | Expression | When the game shows it |
|---|---|---|
| 0 | calm | nothing needed |
| 1 | smile | a happy moment after good care or play, and playful time after the social smile is learned |
| 2 | curious | early cue for nappy, gas, purple crying, bath; alert before the smile |
| 3 | hungry | early hunger cue (rooting, tongue out) |
| 4 | yawn | early tiredness cue |
| 5 | fussy | the cue is getting louder |
| 6 | cry | crying |
| 7 | asleep | sleeping (the baby is turned to lie down in the crib, behind the slats) |

**How they were made:** December 2026, by the project owner with Higgsfield (model GPT Image 2.6, 16:9, 2k, high quality). A first set showed only the head and swaddle (half the baby); this full-body set replaced it. One sheet was generated from a text prompt (with the earlier head-and-swaddle sheet as a style reference); the other 11 are edits of it ("keep everything the same, change only the skin tone and the hair"), so the baby, expressions, swaddle and style match across looks. Hair colour follows the skin tone: light brown for `light`, dark brown for `tan`, black curls for `brown` and `deep`.

Prompt for the first sheet (light skin, a little hair):

> Character expression sheet in the same art style and the same baby face as the reference image, but showing the WHOLE BODY. ONE cute newborn baby drawn 8 times in a clean grid of 4 columns by 2 rows, each cell the same size, the baby centred in its cell, on a plain pure white background. No text, labels, borders, props or shadows. Each drawing shows the baby lying on its back, seen from above and in front, from the top of the head to the feet, nothing cropped, arms and legs clearly separated from the body. The baby wears a soft light-blue footed sleepsuit with cream trim. Fair skin with rosy cheeks, large dark brown eyes with white highlights, a few soft light-brown wisps of hair. Row 1: (1) calm and content, small closed-mouth smile; (2) big joyful laughing smile, arms waving up, legs kicking; (3) curious and alert, small round mouth, one hand reaching up; (4) hungry, mouth open and rooting, tongue visible, a fist near the mouth. Row 2: (5) big sleepy yawn, one arm stretched above the head; (6) fussy, furrowed brows, wobbly lip, fists clenched; (7) crying hard, eyes squeezed shut, tears, fists clenched, legs kicking; (8) fast asleep, peaceful tiny smile, arms relaxed up by the head.

**Keeping it gender neutral:** the generated sheets have a light-blue sleepsuit, which read as "boy". `scripts/make_baby_sheets.js` recolours it to sage green (`SUIT`, using `scripts/recolor.js`) without touching skin, hair or eyes, so keep new sheets light blue or update that rule. A test checks every look for blue and pink.

**Rebuild the WebP files:** put the generated PNGs in a folder named `<skin>-<hair>.png` and run `node scripts/make_baby_sheets.js <folder>`. The script removes the white background, cuts the 8 cells and gives every cell the same size and position. It also clears background showing through gaps between an arm or leg and the body. If the cell size it prints changes, update `BABY` in `src/game.js`.

**Add a look** (for example another skin tone or a hair colour): generate it as an edit of an existing sheet, add its PNG to that folder, rebuild, then add it to `LOOKS` (and the colours in `SKIN_HEX` / `HAIR_HEX` for the drawn fallback) in `src/game.js`, and extend the list in `tests/baby.spec.js`.

**Offline:** only `light-some.webp` is saved with the app up front. Any other look is saved the first time it is used. If a picture can't load, the game shows a simple drawn baby in the chosen colours.

**Licence:** check the Higgsfield plan terms for commercial and open-source use before redistributing these files outside this project.
