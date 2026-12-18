# Data model: SquadFit Wrapped 2026 (feature 038)

**No new DynamoDB items, no backfill, no scheduler (FR-050).** Everything is derived on read from existing items. This
file lists what is read, the derived shapes (pure, in `packages/shared/src/domain/wrapped.ts`) and the two on-phone keys.

## Items read (all existing)

| Item | Key | Read by | Used for |
|---|---|---|---|
| Profiles | `listCommunity()` (completed profiles) | `GET /squad/wrapped`, `GET /squad/pulse` | runners (`leaderboardVisible !== false`), names, avatars, caller's timezone |
| Squad settings | `SQUAD#global / SETTINGS` | both | `timezone` for the open window |
| Squad stats | `USER#<sub> / SQUADSTATS` (batch get, visible members + caller) | `GET /squad/wrapped` | `weeks[<Monday>].days`, `firstWorkoutDate` |
| Caller's entries | `USER#<caller> / ENTRY#<date>#<id>`, `sk BETWEEN ENTRY#<start> AND ENTRY#<end>~` | `GET /squad/wrapped` | roasts only (never another member's entries) |

## Constants

```text
WRAPPED_2026 = {
  year: 2026,
  periodEnd: "2026-12-27",      // a Sunday
  earliestStart: "2025-12-29",  // clamp: Monday of the week holding 1 Jan 2026
  opensOn: "2026-12-30",        // squad timezone, whole days
  closesOn: "2027-01-31",
}
LANES_MAX = 8
ROASTS_MAX = 3
```

Dev stage only: `WRAPPED_OPENS_ON` (env on the `squad-raids` function, from `StageConfig.wrappedOpensOn`) replaces
`opensOn` in `isWrappedOpen(squadToday, opensOn)`; `closesOn` is never overridden. Prod has no value (stack test).

## Derived shapes

### WrappedPeriod
- `start` (Monday), `end` (= `periodEnd`), `weeks: { start, end }[]` (Mon–Sun, same Mondays for everyone).
- Rule: `start = max(earliestStart, weekStart(min firstWorkoutDate of visible members))`; fallback to the caller's own
  first workout; empty when neither exists or `start > end`.

### Runner (server → web)
- `userId`, `displayName`, `avatarUrl`, `isYou`, `weekly: number[]` (one per period week, 0–7), `place`, `total`.
- Only members with `leaderboardVisible !== false` and `total ≥ 1`. A hidden caller is never a runner.

### RaceWeek (derived, both sides, from `weekly`)
- `index`, `totals: Record<userId, number>` (running), `places: Record<userId, number>` (competition rank, `rankRows`),
  `leaders: userId[]` (empty while the max total is 0), `leadChange: boolean` (index ≥ 1, leader set changed and has
  exactly one member).
- `leadChanges` = count of `leadChange` weeks. The server sends it, and the shared function must reproduce it.

### Caption (one per week, data only; wording in `plain.ts`)
Discriminated by `kind`, in FR-015 priority:
| kind | fields |
|---|---|
| `start` | `who: [id]`, `days` |
| `startTie` | `who: id[]` |
| `final` | `who: [winner]`, `days`, `you: { place, behind } \| null` (null when the viewer isn't a runner) |
| `finalYou` | `days`, `ahead`, `second: id` |
| `finalTie` | `who: id[]`, `days` |
| `leadChange` | `who: [id]`, `week`, `neverBack: boolean` |
| `holds` | `who: [id]`, `tiedBehind: id[]` (≤ 3, else `pack: true`) |
| `bestWeek` | `who: [id]`, `days` (≥ 5) |
| `shared` | `who: id[]` |

### YourRace
- `place`, `of`, `total`, `gap`: `{ kind: "behind", ids (≤ 2), others, days } | { kind: "wonBy", days } | { kind: "tiedWin" }`,
  `placeByWeek: number[]`, `leadersByWeek: id[][]`, `comeback: { id, from, to } | null` (climb ≥ 2; ties → better final
  place → name).
- Replaced by `{ hidden: true, total }` for a hidden caller, and by the "starts with your first workout" card for 0 days.

### Lanes
- The top 8 by final place, or the top 7 plus the viewer (`viewerPlace` shown). `scaleMax` = the true largest final total.

### ShareDots
- `{ x: 0..1, isYou }[]`: one spot per distinct final place, evenly spaced (last = 0, 1st = 1). Tied runners share a spot.
  Never derived from totals (FR-041, Q1). Not drawn for a hidden caller or with fewer than 2 runners.

### Roast (caller only; strict union on `id`, ≤ 3 in this order)
| id | figures | fires when |
|---|---|---|
| `leg-day` | `legDays`, `chestBackDays`, `weeks` | `legDays ≤ chestBackDays / 3` and `chestBackDays ≥ 6` |
| `missing-weekday` | `weekday` (0 = Mon … 6 = Sun), `top: [{ weekday, days }, { weekday, days }]` | that weekday 0 days, ≥ 2 others ≥ 3, trained in ≥ 4 weeks |
| `unticked` | `sets`, `days` | `sets ≥ 5` (unticked, dates `< today − 2`) |
| `one-love` | `name`, `days`, `gymDays`, `next: { name, days } \| null` | `days ≥ 0.6 × gymDays` and `days ≥ 8` |
| `night-owl` | `time` ("HH:MM", 24 h local) | latest counted set at 22:30–03:59 on a 04:00-start day |
| `ghost-week` | `weekStart` | a 0-day week between two weeks with workouts (earliest) |

Definitions: counted set = `completed && reps >= 1` on a strength gym entry; workout day = `isWorkoutEntry`; leg day =
counted set with primary in {quads, hamstrings, glutes, calves}; chest/back day = primary in {chest, lats, upper-back}
(`musclesFor`, `GROUP_FALLBACK` for catalog/own/retired).

## On-phone keys (no server state)

| Key | Values | Written | Read |
|---|---|---|---|
| `sf:wrapped:seen:v1:<username>` | `1` | when the story player mounts (not in an admin preview) | `/squad` `WrappedCard` (full card vs. replay row), Workouts `SquadStrip` (line shown until set) |
| `sf:wrapped:roast:v1:<username>` | `on` \| `off` | Roast me, Turn roasts on (on) / Skip, Turn off roasts (off) | story player: opt-in only while unset ("off" sticks); roast cards only while `on`; "Turn roasts on" link on Share while not `on` |

## State: the open window (derived, no stored state)

```text
before 2026-12-30 (squad tz) ── closed: 404 NOT_OPEN, no card, no strip line (admin: ?preview=1 works)
2026-12-30 … 2027-01-31      ── open: card (full → replay row once seen), strip line until seen
after 2027-01-31             ── closed again (admin preview still works)

dev stage: "opensOn" = WRAPPED_OPENS_ON (e.g. 2026-12-18), so dev is open from then until 2027-01-31
```

## State: roast choice (per member, on the phone)

```text
unset ──Roast me──▶ on ──Turn off roasts──▶ off
unset ──Skip──────▶ off ──Turn roasts on (share card)──▶ on
opt-in card: only in "unset"  ·  roast cards: only in "on"  ·  "Turn roasts on" link: on the share card unless "on"
```
