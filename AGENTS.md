# Project Rules: PitchBoss 27 — Career-Only Football Simulator

## 1. Architecture & Module Separation
- Keep domain, simulation, data loading, career orchestration, and UI strictly separated:
  - `src/core-domain/`: Pure TypeScript domain types, xTV formulas, growth curves, tactical calculations, finances, and deterministic hybrid narrative templates. Zero React, DOM, or browser imports.
  - `src/match-engine/`: Deterministic seeded match simulation engine (`simulateMatch` and `createLiveMatchStepper`) with CLI season benchmark runner (`cli-benchmark.ts`). Zero UI dependencies.
  - `src/data-loader/`: Real-world database loader (`real-world-loader.ts`), compiled dataset (`real-world-db.json`), procedural fallback generator, JSON Schema-validated `/datapacks/` loader, and persistence utilities.
  - `src/career-engine/`: Career progression orchestrator (matchweek advancement, AI transfers, season transitions, cup draws, loans).
  - `src/ui/`: React + Tailwind presentation layer only.
- Never embed match simulation math, xTV pricing formulas, growth calculations, or narrative outcome logic directly inside React components.
- Every match and full-season simulation must remain runnable headlessly from the CLI (`npm run sim:benchmark`) for statistical validation.

## 2. Domain Invariants (FC 27 & Community Calibration)
- `baselineOvr` and `dynamicOvrMod` (form + morale) must remain strictly separate fields and be rendered distinctly in the UI.
- Player form updates on a monthly / rolling 5–8 match window (`recentRatings`), avoiding erratic week-to-week spikes; U21 potential (`age <= 21`) is protected from drastic collapse due to low match ratings.
- In-match AI must dynamically adjust mentality, pressing, and risk appetite in the final 15 minutes (`minute >= 75`) based on scoreline and match stakes.
- 1 primary position + up to 6 natural secondary positions carry zero OVR penalty; Player Roles guide match behavior while custom `(x, y)` pitch coordinates on the tactical board carry zero penalty.
- PlayStyles apply bounded percentage bonuses (+6% Base, +10% Plus) over raw attributes—never replacing attributes.
- Personal non-commercial build: real clubs, leagues, stadiums, managers, referees, and players are compiled via `scripts/build-real-db.mjs` into `src/data-loader/real-world-db.json`, with optional runtime overrides via `/datapacks/`.

## 3. Engineering Discipline & Verification
- Explicit over implicit: strong TypeScript typing (`strict: true`), explicit error handling, reproducible PRNG seeds.
- Never mock, fake, or bypass tests or benchmarks. Any engine change requires running `npm run typecheck`, `npm test`, `npm run sim:benchmark`, and `npm run build`.
- At the end of every completed work block, always include a copyable Markdown technical report (` ```markdown ... ``` `) addressed to the developer summarizing changes, architectural choices, verification outputs, and next steps.
