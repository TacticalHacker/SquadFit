# Feature Specification: Set logger fits on one screen

**Feature Branch**: `034-set-logger-fits`

**Created**: 2026-12-17

**Status**: Draft

**Input**: Roshan, after feature 033 shipped: "Very difficult.. adding set I now have to swipe because entire thing
isn't visible at once." His iPhone screenshot showed the strength drawer at 85% of Safari's visible height, with
the footer (PR line, save status, 64 px Tick, Done, Remove) taking about 276 px and only the weight stepper of the
set in focus on screen. Reps and the Tick button needed a scroll.

## Requirement

With Safari's bottom toolbar showing on an iPhone (about 402 × 704 CSS px visible) and in Chrome on a Galaxy S25
(about 360 × 680 visible), opening an exercise shows the whole set in focus (weight and reps) and the **Tick set N**
button with no scrolling.

## What changes

- **Done moves to the header** as a text button where the close X was (strength only). It runs the same path the
  footer Done did (the unticked-sets prompt, then finish). Cardio and locked days keep the old footer.
- **The footer is one slim line over the Tick button**: totals or the PR line (`PrSummaryLine compact`, one 20 px
  line) beside the save status, then Tick (56 px). When nothing is in focus the Tick button becomes Done.
- **Remove from this day** moves under the sets, at the end of the scrolling body.
- **The sheet may use 92% of the visible height** for strength (`BottomSheet tall`), still in `dvh` so Safari's
  toolbar is allowed for.
- **The kg explainer line goes**: its tip sits at the end of the equipment chips, and the set in focus shows a short
  unit after the weight ("kg each", "kg total", "kg stack", "kg added").
- **Tighter type and spacing**: title `text-xl`, a slimmer focused card, 48 px stepper buttons, 48 px set lines.

## Acceptance

1. **Given** a strength exercise with four sets, **When** the drawer opens on a 402 × 704 or 360 × 680 viewport,
   **Then** the set in focus (weight and reps) and **Tick set 1** are fully visible without scrolling.
2. **Given** the header's **Done**, **When** tapped with an unticked set, **Then** the unticked-sets prompt shows, as
   before.
3. Every tap target stays at least 44 px.
