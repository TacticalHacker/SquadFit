# Quickstart: validate Seasonal touches (feature 032)

## Prerequisites

- `pnpm install`, a dev API (`pnpm deploy:dev` already done) and a member account.
- `pnpm dev`, then sign in at http://localhost:3000.
- To try other dates, change the member's timezone in Settings (for example `Pacific/Kiritimati`, UTC+14,
  is a day ahead), or temporarily pass a fixed date to `seasonFor` locally and revert afterwards.

## 1. Domain rules

```sh
pnpm --filter @calci/shared test -- season
```

The cases in [data-model.md](data-model.md) pass (30 Nov … 2 Jan).

## 2. Header: lights and mark (US1)

Today is in December (Christmas phase):

- Every signed-in page: gold dots along the header's bottom edge, a few twinkling, and a gold tree after
  "SquadFit". Check light and dark mode (OS setting).
- With a 27 Dec – 1 Jan date: the tree becomes a sparkle.
- Turn on "reduce motion" (OS): the dots stay still.
- At 320 px wide: bell, settings and avatar stay on one row; the dots are sparser.
- Accessibility tree: the link reads "SquadFit"; no dot or icon is listed.
- With a 2 Jan date: the header matches `main`.

## 3. Greeting (US2)

- `/workouts/gym` and `/workouts` for today: one line under the day nav, e.g.
  "🎄 December · 20 days left in 2026" on 11 Dec.
- Check 25 Dec ("🎄 Merry Christmas, <name>"), 31 Dec ("✨ Last session of 2026?"), 1 Jan
  ("🎆 Happy New Year, <name>. First session of 2027.").
- Hide it, reload: stays hidden. Pick a past day in the day nav: no line.

## 4. Snowfall (US3)

- Open any signed-in page: gold flakes fall continuously behind the cards and text; buttons work normally.
- Tap the snowflake in the header: the snow stops. Navigate and reload: still off. Tap again: it returns.
- DevTools → Rendering → emulate `prefers-reduced-motion: reduce`: the flakes are still.
- Check light and dark mode, and a 320 px wide screen (header icons stay on one row).

## 5. Chrome fixes (US4)

- Phone (or device emulation) in dark mode: the browser bar is espresso, not white; in light mode, paper.
- Header and bottom bar share one background; pressing the bell, settings or a tab gives the same colour.
- Throttle to Slow 4G and reload: a header-shaped placeholder and the bottom bar show, then content
  appears with no jump.

## 6. Gate

```sh
pnpm check
```

Must pass (typecheck, lint, tests). No infra changes, so `pnpm synth` is unaffected.
