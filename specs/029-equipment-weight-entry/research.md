# Research

- **R1 Where equipment lives** — per set. The spec's "ticked sets keep their equipment" allows one day to mix.
  Storage: `sets[].equipment`, `sets[].oneArm`. Absent = old log nobody has classified; `"unknown"` = skipped.
- **R2 Volume** — factor 2 for dumbbell (both arms or one) and one-arm cable, else 1, times typed kg × reps. One
  function, used by `gymTotals`, raid, week volumes, day cards and share cards.
- **R3 Lift keys** — `SQUADSTATS.lifts["<exerciseId>@<equipment>[@1]"]`, each with `exerciseId`, `equipment`,
  `oneArm`; `liftRules: 1` marks the new shape (old stats read as unknown bests). Unknown/absent sets are never walked.
  Big lifts read `@barbell` (pull-ups `@bodyweight`).
- **R4 Last choice** — the variant of the latest session (`entry` or `last`), else the library default. No new item.
- **R5 Question** — the stats rebuild records `unclassified[exerciseId] = latest ticked set without equipment`.
  Answering rewrites all such sets (Skip writes `"unknown"`), so it is never asked again without storing a flag.
- **R6 Answer route** — `PUT /workouts/gym/entries/{date}/{exerciseId}/confirm` with `{ pastLogs }` (date ignored).
  No new CloudFormation resources.
- **R7 Merged built-ins** — removed from `GYM_EXERCISES`, kept in `MERGED_EXERCISES` (old id → base + preset); ids are
  never reused. A catalog row with a built-in's id or name/alias is dropped from the library.
- **R8 Migration** — operator command, dry run by default, one transaction per entry, safe to re-run; combines same-day
  entries (≤ 20 sets) keeping summed minutes and calories; then rebuilds stats like the backfill (no feed posts).
- **R9 Steps** — fixed per chip (2.5 / 5), replacing the 25 kg ladder.
