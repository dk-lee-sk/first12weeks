# v0.2 content and learning changes (for clinical review)

Built on the 14 Dec 2026 main branch. Status of everything below: **pending clinical review**.

## Cards changed or added (src/content.js)
Safer sleep: `safesleep` (rewritten: cot/Moses basket, same room 6 months, premature babies, no bumpers or toys), `sleepspace` (new: sofa, bouncers, car seats, smoke-free, sober carer), `roomtemp` (new: 16-20°C, no hot water bottle).
Crying and carers: `nevershake` (ICON: walk away, check at least every 10 minutes, helpline), `carers` (new: brief everyone), `purple` (extra source).
Parent mental health: `blues` (now points to postnatal depression), `pnd` (new: up to 1 in 10 fathers and partners).
Health checks: `redflags` (new), `checks` (new: newborn exam, heel prick, hearing, health visitor).
Wording and sources tightened: `tired`, `overtired`, `feeds` (baby-led), `stump` (NHS about a week, AAP up to 3), `bath` (top and tail), `swaddle` (NHS and AAP differ; the game uses a sleeping bag), `sleephours`, `nights`, `vaccines` (UK/US schedule token), `nappies`, `poo`.
Not changed: `jaundice`, `urgent`, `reflux`, `weightloss`, `growth` and all 8 scenarios stay as they were on main.

## Open source questions
- `tired` and `overtired`: rewritten to follow the NHS sleep-pattern page and to drop the unsupported "45-90 minute awake window" figure. The tired-sign list itself still has no named public source and is marked "source to be confirmed".
- US crisis line (Parents Helping Parents 800.632.8188) should be checked against the provider's own page before release.
- 12 unchanged cards were not re-verified.

## New learning mechanics (src/game.js, no effect on the seeded balance test)
- Region switch UK/US for wording and helplines (`tx()`), saved in `S.region`.
- Week 1 "set up the crib" step (what belongs in a safe sleep space).
- End-of-day "Quick check" (3 questions drawn from unlocked cards, never scored).
- Parent check-in after weeks 2, 6 and 10 (optional, unscored).
- The sleep action always uses a sleeping bag instead of a swaddle.
