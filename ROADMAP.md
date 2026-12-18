# Roadmap

Status: ✅ done · 🔜 next · ⏳ later

## M0 — Playable prototype ✅
One room, 9 actions, cue system, 12 weeks, 24 learning cards, daily summaries, easy mode, local save.

## M1 — Foundation 🔜
- ✅ Split into content / logic / styles; CLAUDE.md; seeded Playwright season test; CI; GitHub Pages deploy.
- ✅ Energy balance: the reference bot used to end most days at 80–100 energy. Now `cfg(week).strain` (passive drain and per-action cost, ×1.5 in weeks 5–8, ×1.25 in weeks 3–4 and 9–10) and `cfg(week).restRate` (0.15/min) make tiredness bite in the crying peak. The reference bot ends weeks 5–8 at about 35–60, and weeks 1–4 at 55–70. Weeks 9–12 recover to 90+. Resting and asking for help each make a measurable difference (tested in `tests/season.spec.js`). Still to do: move these knobs into `src/balance.js` with the real-world basis.
- ✅ Health panel: weight, length and head vs WHO percentiles, plus today's feeds, nappies, sleep and tummy time. Two new learning cards (`weightloss`, `growth`), marked **pending clinical review**. Later: a unit toggle (kg/cm vs lb/in), a growth chart across the 12 weeks, and a choice of sex-specific curves in M2.
- 🔜 Move balance constants from `cfg()` into `src/balance.js` with comments citing the real-world basis.
- 🔜 Add source URLs to every card (`url` field) and show them as links in the journal.
- 🔜 Accessibility pass: focus order, visible focus, `prefers-reduced-motion`, colour contrast ≥4.5:1.
  *Done when:* Lighthouse a11y ≥95 at 390px.

## M2 — Content credibility
- Clinical review by a midwife or paediatric nurse. Track it per card (`reviewed: 'YYYY-MM-DD'`).
- Feeding-method choice at the start (breast, formula, combination), changing cues, feed durations and copy.
- ✅ "Know when to call" scenarios (first version): 8 practice scenes in weeks 1–6, 8 and 9 (fever, jaundice with pale poo, spit-up, fast breathing, hard to wake, evening crying, few wet nappies, non-fading rash). The player picks watch at home / call today / urgent help now and always gets a kind explanation and a source (NHS pages, checked Dec 2026). No scoring. Three new cards (`urgent`, `jaundice`, `reflux`), all **pending clinical review**. Still to do: reviewer sign-off, an AAP/US wording pass, and scenes for weeks 7 and 10–12.
  *Done when:* every safety-critical card has a matching scenario and a reviewer sign-off.

## v0.2 (Dec 2026) — content and learning
Safer-sleep, ICON crying, postnatal depression (including partners) and health-check cards revised from NHS, Scottish Government and ICON sources; UK/US wording switch; crib set-up step; end-of-day quick check; parent check-ins after weeks 2, 6 and 10; first-person 3D prototype in `3d/`. Changed cards are listed in `CHANGES-v0.2-content.md`. All **pending clinical review**.

## M3 — Feel
- ✅ Sound via Web Audio (`src/audio.js`): soft cries that match the cue and grow with its level, a coo when happy, an effect for each action, a chime for new cards and finished days, and a quiet noise bed while baby sleeps. Off by default, with a header toggle, a start-screen toggle, and a separate "baby crying sounds" switch. Cries are now two real recordings (CC0 / public domain, from Wikimedia Commons) played in loudness-picked stretches, with a synthesised fallback; the effects stay synthesised. Still to do: a recorded coo and happy sounds (none found under a free licence yet), real recordings for feeding, nappy and bath sounds, and tuning by ear with real parents.
- Richer SVG states: feeding pose, burp on shoulder, bath tub, swaddle/sleep sack.
- ✅ Illustrated nursery (generated art) with smooth day, dusk and night cross-fades. Later: a lamp toggle, window weather, an animated mobile.
- ✅ Happy moments: smiles and hearts after good care and play, a "best moment" at the top of each day summary, and a smooth glide of the baby between the rug and the crib. Later: a photo-album page of moments, laughing sounds (a recorded giggle), spontaneous smiles in weeks 6+, and a sourced bonding card.
- ✅ Illustrated full-body baby with 8 expressions (calm, smile, curious, hungry, yawn, fussy, cry, asleep) and a chooser: 4 skin tones x 3 amounts of hair. Later: hair colour and texture options, eye colour, more baby poses (tummy time, bath, in your arms), and a growing baby over the 12 weeks.
- Haptics on phones where supported.

## M4 — Partner mode
- Two named parents with separate energy bars. Pass-and-play on one device first.
- Night-shift planning at the start of each day; the summary compares how load was shared.
  *Done when:* a two-player season completes, and the summary shows each parent's share of feeds, changes and sleep.

## M5 — Learning depth
- End-of-week 3-question check (optional) drawn from unlocked cards.
- ✅ Printable cheat sheet of unlocked cards (journal → Cheat sheet, or Settings): print / save as PDF, or download as text.
- ✅ Feedback button (footer, Settings, About, finale) that opens a prefilled GitHub issue. Later: a lighter form for people without a GitHub account.
- Localisation: string table, then Korean and French.

## M6 — Distribution & validation
- ✅ Installable offline PWA (manifest, icons and service worker; tested with a real offline reload). Fonts are cached after the first visit, but still come from Google Fonts on that visit. Later: self-host the two fonts, and a small "Install" hint for iPhone users (Share → Add to Home Screen).
- itch.io page and press kit.
- 5-couple playtest protocol (`docs/playtest.md`). Success = ≥3 of 5 say they learned something new.
