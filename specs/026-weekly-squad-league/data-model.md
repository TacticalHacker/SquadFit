# Data model: Weekly Squad League

Single table `pk`/`sk` + `gsi1pk`/`gsi1sk`. Dates are `YYYY-MM-DD`. `ws` = Monday of a week (`weekStart`).

## League week item (one per member per week)

`pk = USER#<sub>`, `sk = LEAGUE#<ws>`, `gsi1pk = LEAGUE#global#<ws>`, `gsi1sk = <sub>`

| Field | Type | Notes |
|---|---|---|
| `weekStart` | date | Monday (member-local entry dates) |
| `facts` | `WeekFacts` | see below |
| `points` | int ≥ 0 | `scoreWeek(facts).total` |
| `reachedAt` | ISO | when `points` last changed |
| `dayStart` | `{ date, points, reachedAt }` | values before the first change on squad date `date` (movement, R4) |
| `closed` | `{ points, reachedAt }` | optional; set once by the first write after the week closed (R3) |
| `updatedAt` | ISO | |

`WeekFacts`:

```ts
{
  target: number;            // weekly target in force (ended weeks: the stored one)
  streakAtStart: number;     // streak days when the week started
  workoutDays: string[];     // dates with a workout entry (isWorkoutEntry)
  prs: { date: string; exerciseId: string }[]; // eligible PRs (feature 019 + ≥3 earlier sessions), one per exercise-day
  stepsDays: string[];       // ≥ 8,000 steps, only while steps are shared
  proteinDays: string[];     // protein target hit, only while nutrition is shared and targets confirmed
}
```

## Point events (derived, never stored)

`scoreWeek(facts)` → `PointEvent[]`, `{ type, date, points, sourceId? }`:

| type | points | rule |
|---|---|---|
| `workout_day` | 10 | each workout day |
| `target` | 25 | on the date the count reaches `target` |
| `extra_day` | 5 | the next 2 workout days after the target |
| `pr` | 15 | per eligible PR; ≤ 3 per date, ≤ 6 per week (date order, then exercise id) |
| `steps_day` | 5 | each steps day |
| `protein_day` | 5 | each protein day |
| `streak_bonus` | 10 | `streakAtStart ≥ 14`, dated on the first workout day; none without a workout day |

## League week record (frozen)

`pk = LEAGUE#global`, `sk = WEEK#<ws>`

| Field | Type |
|---|---|
| `weekStart` | date |
| `rows` | `{ userId, rank, points }[]` (visible members with points > 0 at close, rank order) |
| `championId` | string \| null |
| `frozenAt` | ISO |

Written once with `attribute_not_exists(sk)`. History = `begins_with(sk, "WEEK#")`, newest first. A member missing from the community at read time shows as "Former member".

## Title award record

`pk = LEAGUE#global`, `sk = TITLES#<YYYY-MM>`: `{ month, awards: { title, userId, value }[], awardedAt }`, written once (conditional).

Title ids: `consistent`, `ironStreak`, `prMachine`, `biggestLeap`, `stepLord`, `proteinPro`, `leagueChamp`.

## Feed items (existing `FEED#<eventId>` on the author's partition)

| eventId | kind | payload |
|---|---|---|
| `day#<date>` | `workout_day` | `{}`, now listed for every workout day (session card). `postedAt`/`photoKey` only when posted |
| `lgpass#<squadDate>` | `league_pass` | `{ passedId, rank, weekStart }` |
| `lgchamp#<ws>` | `league_champion` | `{ weekStart, points }` |
| `title#<month>#<titleId>` | `title` | `{ month, title, value }` |

`pr#…` items: no longer created; migrated into `day#` (reactions) and deleted by `pnpm admin squad migrate-sessions`.

## SQUADSTATS change

`PrDay.sessionsBefore?: number`: earlier dates with a working set for that exercise (R6). Filled by the next rebuild/backfill.

## State transitions

- Week: **live** (squad now < close) → **closed** (record may still be missing) → **frozen** (record written). Points in a closed week may change (breakdown) but never the record.
- Title month: **racing** (current month) → **awarded** (record written on/after the 1st).
