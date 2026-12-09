# Contracts

- `PUT /workouts/gym/entries/{date}/{exerciseId}` sets: `+ equipment?: Equipment|"unknown"|null, oneArm?: boolean`.
  Omitted equipment → exercise default; `null` → leave unclassified (old row re-saved). `oneArm` is dropped unless
  dumbbell or cable. A merged id lands on its base exercise.
- `PUT …/{exerciseId}/confirm`: `{ updatedAt }` (jump) **or** `{ pastLogs: "perDumbbell"|"bothDumbbells"|"other"|"skip" }`
  → `{ ok: true }`. Own entries only; 404 when nothing is unclassified.
- `GET /workouts/gym` exercise: `+ equipmentOptions, defaultEquipment, defaultOneArm, aliases, pastQuestion
  {date,weightKg,reps}|null`; `bests` becomes `{ [variantKey]: PrBests|null } | null`.
- `POST|PUT /workouts/gym/exercises`: `+ equipment?, oneArm?`.
- MCP `upsert_workout_log`: `+ equipment?, oneArm?` (top level and per set). History/full context sets
  `+ equipment, oneArm`.
- Squad set rows, top sets, PR badges, share rows: `+ equipment?, oneArm?`.
