# PitchBoss 27 — Domain Glossary (`GLOSSARY.md`)

Canonical ubiquitous language shared across `core-domain`, `match-engine`, `career-engine`, `data-loader`, and `ui`.

- **Baseline OVR (`baselineOvr`)**: Structural, permanent player overall rating (1–99). Never altered by short-term form/morale; changes only via monthly/seasonal development or age-profile decline.
- **Dynamic OVR (`dynamicOvrMod`)**: Temporary match/morale/fitness modifier strictly bounded to `[-6, +6]` via rolling 5–8 match EMA form, kept separate from `baselineOvr` and rendered distinctly in UI.
- **Growth Profile**: One of 6 FC 27 career progression archetypes (`DEFAULT`, `EXPLOSIVE_START`, `METEORIC_PEAK`, `CONSISTENT_PERFORMER`, `COMPLETE_TECHNICIAN`, `LATE_BLOOMER`) governing youth acceleration, peak age window, and physical-first decline.
- **Dynamic Potential**: End-of-season adjustment of a player's `potential` ceiling normalized by league average rating, with U21 collapse protection (`age <= 21` protected from drastic drops in Road-to-Glory careers).
- **xTV (Expected Transfer Value)**: Deterministic market valuation formula factoring `baselineOvr`, `potential`, `age`, `contractYearsLeft`, `primaryPosition`, and recent form.
- **SCR (Squad Cost Ratio) & SSR**: UEFA (70%) / Domestic (85%) financial sustainability ratio comparing `annualWages + annualAmortization + agentFees` against `relevantRevenue`.
- **Deeper Simulation**: Background statistical simulation (Dixon-Coles Level A) across all 26 active divisions (Top-5 European Nations Tiers 1–3 + 8 Tier-1 European Leagues) tracking goals, assists, clean sheets, cards, and Dynamic Potential.
- **Level A vs Level B Match Engine**:
  - *Level A*: Bivariate Dixon-Coles + Poisson-Binomial xG model for fast background league resolution.
  - *Level B*: Discrete 5-zone Markov tick engine (`createLiveMatchStepper`) for user/live matches with minute>=75 adaptive AI urgency.
- **PlayStyle & PlayStyle+**: 36 bounded attribute modifiers (+6% Base, +10% Plus) across 6 categories that enhance raw attributes without replacing them.
- **FC IQ Tactical Vision & Role Familiarity**: 7 tactical philosophies (`Balanced`, `Possession`, `High Pressing`, `Wing Play`, `Counter Attack`, `Park the Bus`, `Kick and Rush`) + 37 Player Roles (`Base`, `+`, `++` familiarity) + custom `(x, y)` pitch coordinates with zero out-of-position penalty across 1 primary + up to 6 secondary positions.
- **ACWR (Acute:Chronic Workload Ratio)**: Daily EWMA fatigue and injury-risk ratio (`training-workload.ts`) driving Match Fitness (`PEAK`, `FIT`, `TIRED`, `UNFIT`) and auto-intensity rest decisions.
- **B / U23 Reserve Club**: Linked reserve squad (or €22M newly created Top-5 B-team) receiving promoted Youth Academy graduates before First Team promotion.
