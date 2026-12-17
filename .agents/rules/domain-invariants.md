---
trigger: model_decision
description: Domain invariants for FC27 Career Mode mechanics — Dynamic OVR, xTV, Growth Profiles, 7 positions, 36 PlayStyles, Player Roles, tactical urgency AI, referee profiles, loan min-minutes, and weekly narrative budget.
---

# Domain Invariants: Career-Only Football Simulator

1. **Dynamic OVR & Growth Profiles**:
   - `baselineOvr` reflects true attribute quality; `dynamicOvrMod` (`-4` to `+5`) reflects rolling 5–8 match form and morale, recalculated on a monthly cadence (every 4 matchweeks).
   - Growth Profiles (`Complete Technician`, `Late Bloomer`, `Consistent Performer`, `Default`) shape peak age and decline rate.
   - Players aged `<= 21` have protected potential so Road-to-Glory saves do not destroy youth potential after low match ratings.
2. **Positions, Roles & Free Tactical Board**:
   - Up to 6 natural `secondaryPositions` suffer 0 OVR penalty.
   - `TacticalSlot` `(x, y)` coordinates can be moved freely on the pitch without formation penalties.
   - FC27 `PlayerRole` + `RoleFocus` modulate match engine action weights, with small bonuses for `Role+` / `Role++` affinity.
3. **36 PlayStyles & AcceleRATE**:
   - Base PlayStyle = `+6%` modifier; PlayStyle+ = `+10%` modifier. Raw attributes remain primary.
   - `AcceleRATE` (`Controlled`, `Explosive`, `Lengthy`) shapes short-space creation vs counter-attacking bursts.
4. **Match Engine Calibration**:
   - Late-game tactical urgency (`minute >= 75`) shifts trailing teams to attacking/high-press behavior.
   - Referee profiles (`strictness`, `cardThreshold`, `foulTolerance`) govern cards and fouls.
   - Match ratings (`1.0–10.0`) reward decisive contributions fairly (hat-trick >= `9.0`).
5. **xTV Market, Hijacking & Loans**:
   - `xTV` anchors every fee negotiation.
   - Rival hijacking is filtered by real AI club budget, positional need, prestige, and genuine rivalry/title competition.
   - Outgoing/incoming loans support negotiable `minMinutesPct` tracked over the rolling 8-match window.
6. **Hybrid Narrative & Weekly Budget**:
   - Max 1 unexpected event per week, minimum 6-week cooldown per event category, controllable by `unexpectedEventsFreq` and `pressConferencesFreq`.
   - Transparent player talks trigger from rolling 8-match minutes vs `squadRolePromised`.
