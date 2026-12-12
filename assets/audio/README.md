# Baby cry recordings

Both files come from Wikimedia Commons and are free to use without attribution. We credit them anyway.

| File here | Original | Author | Licence | Length |
|---|---|---|---|---|
| `newborn-cry.ogg` | [Crying newborn baby.ogg](https://commons.wikimedia.org/wiki/File:Crying_newborn_baby.ogg) | the_yura | CC0 (public domain dedication) | 23.1 s |
| `wanting-cry.ogg` | [Baby long wanting cry.ogg](https://commons.wikimedia.org/wiki/File:Baby_long_wanting_cry.ogg) | natalie (PDSounds) | Public domain | 18.4 s |

The files are used as they are, with no editing. `src/audio.js` plays short stretches of them:

- **`wanting-cry` is the hunger cry.** `newborn-cry` is used for tiredness, nappy, wind and unexplained crying, at slightly different speeds so the cues sound different.
- Stretches are chosen by loudness: soft whimpers for early cues, fuller cries for louder ones. Each stretch is normalised to a comfortable volume and a limiter stops anything loud or sudden.
- The start and end times of every stretch are listed in `SEG` in `src/audio.js`. They came from a loudness analysis of each file (bursts above 12% of the loudest moment, merged when less than 0.25 s apart).

There is no recorded coo, whimper-in-sleep or happy sound yet. If you add one, list it in `FILES`, `SEG` and `CLIPMAP` in `src/audio.js`. Keep the licence as CC0, public domain or CC BY, and add it to the table above.
