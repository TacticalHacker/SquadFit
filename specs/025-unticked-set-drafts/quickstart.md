# Quickstart: Catch unticked sets (025)

Prereqs: `pnpm install`, `pnpm dev` against the dev API (deployed with this branch), and a member with history.

1. **Counting**: open Leg Extension today, set 3 rows, tick 1, Save. The footer, row and day totals show 2.5 min / 15 kcal and that set's volume only.
2. **Untouched prefill**: open an exercise with a last session, close without touching. No prompt, nothing saved, no row label.
3. **Prompt**: open an exercise, change a weight on 2 rows without ticking, swipe down. The "2 sets not ticked" sheet appears.
   - **Keep as draft**: the row shows amber "2 not ticked", and the day totals are unchanged.
   - Reopen and close, then **Mark done**: sets count, and the PR/raid toast appears as usual.
   - Repeat with **Discard**: the unticked sets are gone. If none were ticked, the entry is removed.
4. **Morning line**: with drafts kept on yesterday, open `/workouts/gym`. "Yesterday: N sets not ticked · Review" appears. Review opens yesterday. Reload: the line is gone.
5. **Locked day**: view a day 4+ days ago with unticked sets. No label, no unticked rows.
6. **Migration**: `pnpm admin gym volume-backfill --stage dev`, then `pnpm admin squad backfill --stage dev`. The 26 Nov Leg Extension shows 0 kg, 0 min. Re-running updates 0 entries.
7. `pnpm check` passes.
