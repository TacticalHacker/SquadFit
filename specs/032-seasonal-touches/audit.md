# UI audit: header, navigation and theme (feature 032)

**Date**: 2026-12-11 · **Scope**: signed-in app shell (top header, desktop tabs, phone bottom bar),
the theme tokens in `apps/web/src/app/globals.css`, and the shared class strings in `form-bits.tsx`.
Light and OS dark mode ("dark gold" = espresso + turmeric) were both reviewed.

## What works and stays

- One accent with a clear hierarchy: solid turmeric only on the primary button, text-safe amber/gold for
  the active tab, selected day, rank #1 and PRs, neutral ink for links.
- Calm chrome: one-row header on phones (wordmark, bell, settings, avatar), three tabs in the bottom bar
  within thumb reach, the same three tabs as underlined text on wider screens.
- Global focus ring, 44 px touch targets, reduced-motion respected everywhere, no gradients or glows.

## Findings

| # | Area | Finding | Impact | Recommendation |
|---|------|---------|--------|----------------|
| A1 | Header vs bottom bar | The header uses the page colour; the phone bottom bar uses the raised surface colour. In dark mode the header melts into the page while the bar sits on a lighter band. | Low: the two pieces of chrome look like they come from different designs. | Use the same surface for both (the page colour with the hairline border reads calmest). |
| A2 | Desktop tabs | The active tab's gold underline sits about 12 px above the header's bottom border, so it reads as a floating underline rather than a tab. | Low, desktop only. | Let the tab row reach the header's bottom edge so the underline sits on the border. |
| A3 | Header icon buttons | Bell and Settings press to the `surface-2` colour; the bottom-bar tabs press to the `press` colour. Their class strings are written inline instead of coming from the shared set. | Low: press feedback differs between the top and bottom of the same screen. | One press colour for all chrome buttons; one shared class string. |
| A4 | Mobile browser chrome | No browser theme colour is declared, so the phone's address/status bar stays the browser default (white or grey) above the paper or espresso page. | Medium on phones: the most visible seam in dark mode. | Declare the page colour as the browser theme colour for light and dark. |
| A5 | Token drift | CLAUDE.md says the turmeric fill is `#FFBE0B`; the stylesheet uses `#F5B82E` since the Workouts refresh, while the dark focus ring and raid shade 1 still use `#FFBE0B`. | Low: two near-identical golds on one screen; docs wrong. | One turmeric value in the stylesheet; update CLAUDE.md's Theme section. |
| A6 | Loading state | While the session loads, the whole shell is replaced by a small "Loading…" line at the top-left with no header, so the page jumps when the header appears. | Low–medium: a flash on every cold load. | A header-shaped placeholder (wordmark + empty icon slots) so nothing moves. |
| A7 | Unread badge | Solid gold count on the bell. Contrast passes in both modes, and a tiny badge is allowed solid by the theme. | None. | Keep. Seasonal touches must not add a second solid gold element in the header. |

## Constraints the seasonal touches must respect (from the theme and constitution)

- No emoji as icons, no gradients, glows, blur, confetti or scale animations; lucide icons only at
  16–20 px with stroke 1.75; motion is opacity only and stops under reduced motion.
  *Exception agreed on 2026-12-11 for this season only (spec Clarifications): emoji in the greeting
  text, the tree mark, twinkling string lights and a once-a-day gold snowfall.*
- Colours only from existing tokens; gold stays the single accent (no red/green "Christmas" colours).
- "Today" is the member's own local date (constitution V), never server UTC.
- No new data about members is shown to anyone (constitution VI).
