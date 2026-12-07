# Data Model: Squad Programs (027)

Single table `pk`/`sk` + `gsi1pk`/`gsi1sk`. No new tables or indexes. All dates are `YYYY-MM-DD`.

## Program: `PROGRAM#<programId>` / `META`

Ids: `pg-<yyyyMMdd>-<6 base36>` (creation date).

| Field | Type | Notes |
|---|---|---|
| `programId` | string | |
| `squadId` | `"global"` | |
| `name` | string 1–40 | |
| `pitch` | string ≤ 200 | |
| `startDate` | date | squad-timezone calendar date S |
| `lengthDays` | int 7–60 | |
| `checks` | `{ meals?: { min: 1–5 }, moved?: true, protein?: true, steps?: { min: 1000–50000 } }` | ≥ 1 key |
| `clearDays` | int `ceil(L/2)`…L | default `ceil(2L/3)` |
| `sections` | `{ title, body }[]` 1–8 | plain text guideline sections |
| `weekFocus` | string[] ≤ ceil(L/7) | index = program week − 1 |
| `suggestedTargets?` | `{ dailyCalorieTarget, dailyProteinTarget }` | offered at join, off by default |
| `publishedAt?` | ISO | absent = draft |
| `cancelledAt?` | ISO | |
| `createdBy`, `createdAt`, `updatedBy`, `updatedAt` | | `updatedAt` = optimistic lock |
| `gsi1pk` | `SQUADPROGRAMS#global` | lists all programs (admin, card lookup) |
| `gsi1sk` | `<startDate>#<programId>` | |

**State (derived, never stored)**: `draft` → (`publish`) → `upcoming` → `live` → `settling` (2 days) → `ended`. From `draft` or `upcoming`, an admin can `delete`. From `upcoming`, `live` or `settling`, an admin can `cancel`, which makes it `cancelled`.

**Locks**: live and settling: `startDate`, `lengthDays`, `checks` and `clearDays` are locked. Ended and cancelled: read-only.

## Membership: `USER#<sub>` / `PROGRAM#<programId>`

| Field | Type | Notes |
|---|---|---|
| `userId`, `programId` | | |
| `joinedAt` | ISO | latest join (order on the card) |
| `joinDate` | date | member-local; max(S, local date of first join); kept on rejoin |
| `goal` | `{ type: "lose", kg } \| { type: "protein" } \| { type: "habit" }` | private |
| `leftAt?` | ISO | present = not in the program |
| `counted` | date[] sorted | counted days in the window |
| `milestones` | `{ d7?: date, d14?: date }` | stickers, kept forever |
| `clearedAt?` | date | first date counted ≥ target; kept |
| `version` | int | conditional put (one retry) |
| `updatedAt` | ISO | |
| `gsi1pk` | `PROGRAMMEMBERS#<programId>` | **only while joined** (removed on leave) |
| `gsi1sk` | `<joinedAt>#<sub>` | join order |

The **target** is derived as `ceil(clearDays × windowDays / lengthDays)` with windowDays = S+L−1 − joinDate + 1. It is never stored.

**Access patterns**:

| Need | Read |
|---|---|
| Card members for program P | Query gsi1 `PROGRAMMEMBERS#P` |
| Member's memberships (active one, badge count, profile line) | Query `pk = USER#<sub>`, `begins_with(sk, "PROGRAM#")` |
| Current / upcoming programs | Query gsi1 `SQUADPROGRAMS#global`, filter by status in code |

## Feed moments: `USER#<sub>` / `FEED#prog#<programId>#<moment>`

`moment` ∈ `joined` | `d7` | `d14` | `cleared`. `kind`:
- `program_joined`, payload `{ programId, name }`
- `program_milestone`, payload `{ programId, name, days: 7 | 14 }`
- `program_cleared`, payload `{ programId, name, days }`

Each has `gsi1pk = SQUADFEED#global`, the usual reaction counts, and `RX#` items via the existing reaction code. They are only written for members visible on the leaderboard. They are deleted on leave and when a d7/d14 condition is no longer true before cleared (R6). `refreshSquadStats` leaves the `prog#` prefix alone.

## Derived, never stored

- **DayResult** (`dayResult`): `{ date, passed: { meals?, moved?, protein?, steps? }, counts }`.
- **OpenChecks** (today, own only): `("meals" | "moved" | "protein" | "steps")[]` with `mealsNeeded`.
- **WeekSummary** (own only): `{ week, from, to, counted, days, liftsImproved, proteinDays?, weightChangeKg?, hint? }`.
- **GoalProgress** (own only): `{ type: "lose", kg, changeKg | null }`.
- **Hint**: `"quick_loss" | "recovery"`, at most one per program week.

## Unchanged items read

- Food entries (meal, protein, pending).
- Workout entries (workout day, gym sets for `sessionTrend`).
- `ACTIVITY#<date>` (steps).
- `WEIGHT#…` (own summary only).
- `SQUADSTATS` (lifts improved).
- Profile (timezone, step goal, confirmed protein target, leaderboard visibility).
- Squad settings (timezone).

## Built-in foods (code)

`STANDARD_FOODS` adds `sf-paneer-bhurji`, `sf-palak-paneer`, `sf-veg-kootu` and `sf-cucumber-salad`, and renames the `sf-roti` display name (44 items).
