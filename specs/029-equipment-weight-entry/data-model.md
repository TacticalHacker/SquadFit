# Data model

No new items or keys.

| Item | Change |
|---|---|
| `ENTRY#<date>#<exerciseId>` (gym strength) | `sets[]` += `equipment?` (`dumbbell\|barbell\|cable\|machine\|bodyweight\|unknown`), `oneArm?` (only when true). `volumeKg` derived with the factor. |
| `GYMEX#gc-…` | += `equipment?`, `oneArm?` (the member's defaults) |
| `SQUADSTATS` | `lifts` keyed per variant, entries += `exerciseId`, `equipment`, `oneArm`; PR days += `equipment`, `oneArm`; += `unclassified`, `liftRules: 1` |
| `GYMLAST` | unchanged shape; its sets carry the new fields |

Library (code): `EQUIPMENT_BY_ID[id] = { options, default, ask }`, `ALIASES`, `MERGED_EXERCISES`.
