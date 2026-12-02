# Data model: Catch unticked sets (025)

No new DynamoDB items or attributes.

## Gym entry (existing, `USER#<sub>/ENTRY#<date>#<exerciseId>`, `kind: "gym"`)

| Field | Change |
|---|---|
| `sets[].completed` | `false` now means **draft set**: counted nowhere. |
| `minutes`, `calories` | Strength: 2.5 min / 15 kcal per **ticked** set (was every set). Unchanged when `aiNote` is set (AI adjustment). |
| `volumeKg` | Ticked sets only (unchanged since 023). |

## Drawer row (client state, also inside on-device drafts `sf:gymdraft:v1:...`)

| Field | Meaning |
|---|---|
| `touched?: boolean` | `false` = prefilled by the app (last session, defaults, Repeat), never saved unless ticked or edited. `true` or absent = the member's own row. |

State transitions per row:
- prefilled (untouched) → edited (touched) on a weight/reps change.
- Any row → done on a tick.
- On leave:
  - untouched + unticked → dropped.
  - touched + unticked → the prompt: done, draft (saved unticked) or discarded.

## GymView (response of `GET /workouts/gym`)

`earlierDrafts: { date: Date, sets: int ≥ 1 }[]`, newest first. Present only for today's view and only for days in the edit window before today. Defaults to `[]`.

## On-device marker

`sf:draftreview:v1:<username>:<date>` = `"1"` once the morning line for that day was shown and reviewed or dismissed.
