# First 12 Weeks — project guide for Claude Code

A no-fail, open-source learning game for expecting parents. One nursery, one newborn, twelve in-game days (one per week of life). The player learns to **read baby cues** and look after themselves. It's not a test of reflexes.

## Product principles (non-negotiable)
1. **No failure state.** Nothing dies, ends or scores "game over". Wrong choices explain the cue that was missed.
2. **Teach cue-reading.** Cues show up before crying does. Meters and hints stay off by default (Easy mode only).
3. **Honest but kind.** Tiredness, crying peaks and night feeds are real and stay in. Treat them with empathy, never as punishment.
4. **Parent wellbeing is part of the loop.** Resting, asking for help and stepping away safely are valid moves, never penalised.
5. **Inclusive by default.** No assumptions about gender, family structure or feeding method (breast, formula and combination are all normal).

## Content rules (health information)
- Every learning card in `src/content.js` needs a public source in `s`. Use AAP/HealthyChildren.org, NHS, CDC, WHO or national equivalents. Never use blogs or forums.
- Paraphrase the guidance. Never copy text from sources.
- Phrase it as education, not advice. When a decision is safety-critical (fever, pale poo, breathing, dehydration), the card ends with "contact your doctor/midwife".
- If sources disagree or the evidence is soft, say so ("ranges vary").
- Mark new or changed cards in the PR description so a clinical reviewer can check them. Status: **pending clinical review** for all v0.x content.

## Architecture (no build step)
```
index.html        markup + SVG nursery scene
src/style.css     all styles (CSS variables at :root)
src/content.js    CARDS, WEEKS, CUES, LESSON  → window.F12_CONTENT
src/growth.js     WHO growth tables (weight, length, head; weeks 0–13) and the baby's growth model → window.F12_GROWTH
src/audio.js      synthesised sound (Web Audio) → window.F12_AUDIO
src/game.js       state, simulation (stepMinute), actions (EFF), rendering, modals, health panel, cheat sheet
tests/            Playwright: content integrity, growth data + health panel, sound/cheat sheet/feedback, full 12-week bot season
```
- Plain classic scripts so `index.html` opens straight from disk. Don't add a bundler or framework unless a roadmap item clearly needs one.
- Time model: `S.min` counts game minutes from 07:00 (1440 per day). One real second is 5 game minutes × speed, ×4 while resting or while a helper is on shift.
- Needs: `needs()` turns baby state into cue strengths 0–100. `top()` is the strongest cue ≥35. Levels: early <60, mid <85, late (crying) ≥85.
- Balance knobs live in `cfg(week)` in `game.js` (feed interval, awake window, feed length, crying-peak probability, nap and night lengths, parent `strain` and `restRate`).
- `window.__F12` exposes state and functions for tests. Keep it.
- Save: `localStorage` key `first12weeks.v2`, always wrapped in try/catch. Bump the version key whenever you change the state shape. (v2 added `S.g`, the baby's growth profile; v1 saves are ignored.)
- Health panel: weight, length and head from `src/growth.js` (WHO percentile tables copied exactly, boys and girls averaged so there is no sex assumption), plus today's feeds, nappies and sleep. It shows only numbers and bars by default; everything else (units, typical ranges, percentiles, tummy time, baths, source) sits behind a "More info" button. The journal collapses cards the same way. Keep new text behind such buttons. Phone: a strip under the energy bar opens a sheet. Wide screens (≥900px): a live side panel. Week 1 weight dips a little below birth weight (a game choice, noted in `growth.js`) and shows no percentile until week 2. `growth.js` must never call `Math.random` or the seeded balance test shifts; it uses `crypto` for the baby's profile.
- Sound: `src/audio.js`. Baby cries are real recordings (`assets/audio/`, CC0 / public domain, credited in About and the README there) played in short loudness-picked stretches; a synthesised voice is the fallback while they load. Effects, chimes and the sleep noise bed are synthesised. **Off by default**, prefs in `localStorage` key `first12weeks.sound` (`{on, cry}`). Every sound needs an on-screen counterpart (the game must work muted). Cries stay soft (a cue, not an alarm) and have their own switch. `audio.js` must never call `Math.random` (it has its own tiny PRNG) or the seeded balance test shifts; a test enforces this. Game hooks: `AU.action(k)`, `AU.card()`, `AU.day()`, `AU.cry(soundInfo())` once per second, `AU.ambient(asleep)`.
- "Know when to call": `SCENARIOS` in `content.js` (one per week at most, shown by `maybeScenario()` from the real-time tick at about 12:00, never from `stepMinute`). Three answers (watch / call today / urgent now), always a kind explanation, no scoring, and the answer unlocks a card. Every `why` must name who to contact; a test enforces it, plus sources and a mix of answers. Wording follows the NHS pages named in each `s`. Mark new or changed scenarios and cards for clinical review in the PR.
- Scene art: the nursery is three generated pictures in `assets/scene/` (day, dusk, night; see its README for prompts and how to rebuild). `skyMix(hour)` in `game.js` cross-fades them. The baby is drawn on top: awake on the rug, asleep in the crib (see `POS` in `game.js`; the baby is turned 90° to lie down; the origin is the bottom centre of the picture, the feet), with the crib slats redrawn in front through `#slatClip`. If you change the pictures, keep the crib, rug and slats where they are or update those numbers.
- Keep it gender neutral: no gendered pronouns or "boy/girl" in any text (a test enforces it; use "they" or "the baby"), and no blue-for-boy or pink-for-girl clothes or bedding. The baby's sleepsuit is sage green and the crib sheet a soft oat, both recoloured in the build scripts.
- The baby: 12 illustrated looks (4 skin tones x 3 amounts of hair) in `assets/baby/`, 8 full-body expressions per picture (calm, smile, curious, hungry, yawn, fussy, cry, asleep). The whole baby is shown, lying on its back in a sleepsuit. See its README for prompts, the cell order and how to rebuild or add a look. `exprFor()` picks the expression from the top need, `paintBaby()` swaps the cell by changing a viewBox (no re-fetch), and `lookPicker()` is the "Your baby" chooser on the start screen and in Options. The choice is saved in `localStorage` key `first12weeks.look` (`{skin, hair}`), separate from the game save, so Restart keeps it. `moveBaby()` glides the baby between the rug and the crib in an arc (Web Animations, about 1.6 s, skipped for reduced motion); the real transform is always set as the attribute, the animation only draws the trip.
- Happy moments: `joy()` and `JOY` in `game.js`. A good response, tummy time or a spare cuddle gives a smile (`b.glow`, a few game minutes), a 💛, a kind line and a tally (`S.ws.joy`, `S.bestToday`); the day summary leads with them, and a quiet day gets a gentle line. Moments are never random and never change a need, so the seeded balance test is unaffected. A cool-down (`b.joyCd`) keeps them special. Weeks 1–5 say honestly that early smiles are mostly reflex. A simple drawn baby in the chosen colours (`babyVector`) shows while a picture loads or if it can't. Offline, only `light-some` is saved up front; other looks are saved when first used.
- Installable and offline: `manifest.webmanifest`, `sw.js` and `icons/` (the icon is `icons/icon.svg`; run `node scripts/make_icons.js` to rebuild the PNGs). The worker caches every file in its `ASSETS` list, serves cache-first and refreshes in the background, so a new version shows on the next open. When you add or rename a file the page loads, add it to `ASSETS` in `sw.js` **and** to the copy line in `.github/workflows/pages.yml`, and bump `VERSION` in `sw.js`. A test checks both lists and does a real offline reload. Registration only happens over http/https, so opening `index.html` from disk skips it.
- Cheat sheet: `openCheat()` lists unlocked cards, prints through `@media print` (only the open sheet shows) and downloads as text. Opens from the journal and Settings.
- Feedback: `FEEDBACK_URL` opens a prefilled new issue on the project's GitHub (public, so the copy tells people to leave out personal details). Never put user data in that URL.
- Phone header must stay on one line at 390px (the `max-width:420px` rule shrinks the buttons); a test checks "Week 12 of 12" isn't wrapped.

## Balance targets (checked by `tests/season.spec.js`)
Per in-game day, with the reference bot:
- Feeds 8–14 · baby sleep 12–18 h · wet nappies ≥5
- Crying minutes: low outside weeks 5–8, visible rise during the peak
- Parent energy at end of day (bot rests whenever baby sleeps): ≥25 every week, ≤60 in weeks 5–8, and avg of weeks 5–8 at least 10 below weeks 1–4 and 25 below weeks 9–12. Resting beats not resting, and asking for help beats resting alone.
- No page errors. The season reaches the finale and unlocks ≥18 cards.

## Commands
- `npm install` then `npx playwright install chromium` (first run only)
- `npm test`: content checks plus a full seeded 12-week season (prints per-week stats)
- `npm start`: serves locally at http://localhost:4173. Opening `index.html` directly also works.

## Definition of done for any change
1. `npm test` passes.
2. You played the affected flow in a browser (mobile width ~390px): no layout overflow, and buttons still fit in 3×3.
3. New health content follows the content rules above.
4. Update `ROADMAP.md` status if a roadmap item moved.

## Style
Warm, calm, plain English. UK/US-neutral where possible ("nappy/diaper" is a known gap, see roadmap: localisation). Keep copy short: it's read on phones.
