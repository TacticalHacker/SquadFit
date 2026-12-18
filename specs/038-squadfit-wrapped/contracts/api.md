# API Contracts: SquadFit Wrapped 2026 (038)

The zod schemas live in `packages/shared/src/contracts/wrapped.ts` (new), plus one field on
`contracts/squad-pulse.ts`. All responses are strict. Every route needs a Cognito token. No new function: both routes
are served by `squad-raids` (dispatch on `routeKey`).

## Error code

`ApiErrorCodeSchema` gains `"NOT_OPEN"` (404, outside the Wrapped window).

## `GET /squad/wrapped[?preview=1]`

- 404 `NOT_OPEN` when the squad-timezone date is outside 2026-12-30 … 2027-01-31, unless `preview=1` **and** the caller
  is an admin (`Caller.isAdmin`). A member sending `preview=1` gets the same 404.
- Dev stage only: `WRAPPED_OPENS_ON` (a `YYYY-MM-DD` env var on this function) replaces the opening date for both this
  route and `GET /squad/pulse`. Prod has none.
- 409 `PROFILE_REQUIRED` when the caller has no profile (same as pulse).
- Never logs names, workout days, roasts or entries (FR-052).

```ts
WrappedWeek = { start: date /* Monday */, end: date /* Sunday */ }

WrappedRunner = {               // members with leaderboardVisible !== false and ≥ 1 workout day in the period
  userId: string,
  displayName: string,
  avatarUrl: string | null,
  isYou: boolean,
  weekly: int[],                // one per period week, 0–7, same length as period.weeks
  place: int,                   // final competition rank (1, 1, 3)
  total: int,                   // sum of weekly
}                               // never timezone, username, calories, body weight, kg or volume (FR-051)

WrappedRoast =                  // caller only, ≤ 3, in this order when present
  | { id: "leg-day", legDays: int, chestBackDays: int, weeks: int }
  | { id: "missing-weekday", weekday: int 0–6 /* 0 = Monday */, top: [{ weekday: int, days: int }, { weekday: int, days: int }] }
  | { id: "unticked", sets: int, days: int }
  | { id: "one-love", name: string /* the caller's own exercise name */, days: int, gymDays: int, next: { name: string, days: int } | null }
  | { id: "night-owl", time: string /* "HH:MM", 24 h, caller's timezone */ }
  | { id: "ghost-week", weekStart: date }

WrappedResponse = {
  year: 2026,
  preview: boolean,             // true when served outside the window to an admin
  period: { start: date, end: date, weeks: WrappedWeek[] },   // weeks may be [] (nobody trained)
  race: {
    runners: WrappedRunner[],   // ≥ 2; ordered by final place, then name
    leadChanges: int,
  } | null,                     // null with fewer than 2 runners
  you: {
    inRace: boolean,
    hidden: boolean,            // leaderboardVisible === false
    total: int,                 // the caller's workout days in the period (also when hidden)
    place: int | null,          // null when not a runner
  },
  roasts: WrappedRoast[],       // [] = "nothing to roast" (or 0 workout days, where the web shows no roast cards)
}
```

**Invariants** (handler test + schema):
- A hidden caller is never in `race.runners`, `you.hidden = true`, `you.place = null`.
- A hidden member's `firstWorkoutDate` never sets `period.start`.
- `race.runners[i].place/total` and `race.leadChanges` equal what `buildRace` (shared) computes from the same `weekly`.
- `roasts` come only from the caller's own entries.

## `GET /squad/pulse` (feature 023), one new field

```ts
SquadPulse = {
  ...existing,
  wrappedOpen: boolean,         // default false (an older API parses as closed); true inside the window, squad timezone
                                // (dev: from WRAPPED_OPENS_ON)
}
```

`wrappedOpen` ignores `preview` (admins outside the window reach `/wrapped?preview=1` by URL only, spec assumption).

## Web routes (no API)

| Route | Behaviour |
|---|---|
| `/wrapped` | Story player. `notFound()` on 404 `NOT_OPEN`. Full screen, forced dark, own `error.tsx`. ✕ → `/squad`. Roast choice: opt-in only while unset, "off" sticks, "Turn roasts on" link on the share card. |
| `/wrapped?preview=1` | Same, passing `preview=1` to the API (works only for admins). |
| `/squad` | `WrappedCard` first while `pulse.wrappedOpen`: full card until `sf:wrapped:seen:v1:<username>` is set, then a one-line "Replay your 2026 Wrapped" row. |
| `/workouts/gym`, `/workouts` | `SquadStrip` shows "Your 2026 Wrapped is here" in place of its folded summary text (same row, same height) while `wrappedOpen` and the seen flag is unset; the strip renders for it even when it has nothing else to show. |

## Share image (browser only)

`drawWrapped(ctx, input)` in `lib/share-render.ts`, 1080 × 1920, JPEG q0.9, file `squadfit-wrapped-2026.jpg`.

```ts
WrappedShareInput = {
  place: { place: int, of: int } | null,   // null: hidden, not a runner, or < 2 runners
  totalDays: int,
  weeks: int, leadChanges: int,
  dots: { x: number /* 0–1, by final place only */, isYou: boolean }[] | null,
  roast: { big: string, unit: string, line: string } | null,
  show: { place: boolean, days: boolean, roast: boolean },
  fonts: ShareFonts & { display: string },  // hashed family read from the Wrapped root's --font-plex-sans-display
                                            // (not body); "700" loaded via document.fonts.load before drawing
}
```

Never another member's name, avatar or number (FR-041, SC-005).
