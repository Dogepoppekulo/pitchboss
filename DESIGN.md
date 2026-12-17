# PitchBoss 27 — Design System (`DESIGN.md`)

## 1. Visual Philosophy
PitchBoss 27 is a **Career-Only Football Simulator** inspired by EA Sports FC 27 Career Mode and Football Manager.
- **Mode**: *Operate* — high-density, scannable, low-chrome surfaces where club crests, competition colors, and tabular numbers carry visual weight.
- **Desktop Zero-Scroll Invariant**: All primary screens fit cleanly inside `100dvh` (`lg:h-dvh lg:overflow-hidden`) with internal scrolling strictly scoped to data tables and long lists.
- **One Bright Element**: Reserve luminous club auras (`AuraCard`) and primary accent fills for the active focal card on each screen (*Next Match*, *Team Focus*, *Live Scoreboard*, *Shortlist & Deals*).

## 2. Dynamic Club Color System
`src/ui/utils/club-theme.ts` computes WCAG-compliant CSS custom properties on `:root` and `.pb-club-canvas` from the managed club's `primaryColor` and `secondaryColor`:
- `[data-club-mode="dark"]`: deep tinted navy/graphite canvas (`--club-bg-deep`, `--club-panel-top`, `--club-panel-bottom`), crisp white primary ink, high-contrast lime/gold accent (`--club-accent`).
- `[data-club-mode="light"]`: clean light studio canvas (for light-primary clubs such as Juventus) with dark ink (`#111111`), high-contrast dark action fills (`--club-btn-bg`), and `.pb-preserve-dark` escape hatch for dark poster banners.

## 3. Typography & Rhythm
- **Display**: `'Barlow Condensed'` (uppercase condensed headings, match scores, OVR diamonds).
- **Body**: `'Inter'` (UI labels, descriptions, table cells).
- **Tabular Figures**: `'JetBrains Mono'` with `font-variant-numeric: tabular-nums` (`.font-mono-num`) for all currencies, OVR/POT, dates, minutes, and standings columns.
- **Spacing**: 4px base grid (`gap-2`, `gap-2.5`, `gap-3`, `p-3`, `p-3.5`, `p-4`).

## 4. Motion & Accessibility Floor
- **Explicit Transitions Only**: Never use `transition: all`. Enumerate `transform`, `opacity`, `border-color`, `box-shadow`, `background-color`.
- **No Idle Loops**: Avoid infinite breathing/shimmer loops on static chrome; reserve motion for state transitions (`AnimatePresence`, `AnimatedNumber`, `SlidingTabs`), cursor-tracked spotlights (`--aura-x`/`--aura-y`), and live match telemetry.
- **Keyboard & Reduced Motion**: Global `:focus-visible` ring and complete `@media (prefers-reduced-motion: reduce)` fallbacks across `src/index.css` and `src/styles/transitions.css`.
