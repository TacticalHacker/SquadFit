# Quickstart

`pnpm check && pnpm synth`

Rollout — just after Monday 00:00 (squad timezone), web first (its schemas accept both old and new responses), API
immediately after:

1. Merge to main (Amplify builds the web), `pnpm deploy:dev`.
2. Right away: `pnpm admin gym equipment-migrate` — review the merge list, then `--apply`. It also rebuilds every
   member's volume, squad stats and counting raids, so no other backfill is needed. A save to a merged exercise's day
   in the gap would be combined with the old entry, doubling those sets.
3. Do **not** re-run `squad league-backfill` (closed weeks must not change).

Check: open Bicep Curl → Dumbbell, "KG PER DUMBBELL", 15 × 10 ticked → 300 kg; search "single arm pushdown" → Tricep
Pushdown, Cable, One arm.
