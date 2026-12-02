# Research: Catch unticked sets (025)

## R1. One counting rule: ticked sets only

- **Decision**: `gymTotals` (`domain/gym.ts`) counts minutes (2.5) and calories (15) per **ticked** set, like volume. The drawer footer, `saveGymEntry` and the migration all call it, so one change covers them. `dayMuscleLoad` (`domain/muscle-map.ts`) counts ticked sets with reps ≥ 1.
- **Rationale**: Spec FR-001/FR-002. PRs (`isWorkingSet`), workout days (`isWorkoutDay`), streaks, the raid, boards, share and feed already require `completed`. Day totals, the 7-day strip, the food ledger's "burned" and MCP totals all read the stored `minutes`/`calories`, so they follow on the next save or after the migration.
- **Alternatives**: a separate "draft" set state (rejected: `completed: false` already means exactly that, and it would need a contract and data change for no gain).

## R2. Draft set = stored set with `completed: false`

- **Decision**: No new attribute. A "draft set" is a stored set that isn't ticked. An "untouched prefill" exists only in the drawer's state (and the Repeat on-device draft), never on the server.
- **Rationale**: The spec's "pending" state is already persisted this way (constitution VII).

## R3. Telling prefilled rows from edited rows

- **Decision**: `DrawerRow` gains optional `touched?: boolean`. `initDrawer` sets `touched: true` for rows from the saved entry and `touched: false` for rows from `last` or defaults. The reducer sets it on `weight`, `setWeight`, `reps`, `setReps` and `toggleDone`. `addSet` creates `touched: true`. `defaultReps` changes don't touch rows. An absent value (on-device drafts saved before this feature) reads as touched, so the member is asked rather than losing data.
- New pure helpers in `domain/gym-drawer.ts`:
  - `pendingCount(state)` = rows not ticked and touched.
  - `resolveDrawer(state, choice)` returns the rows to save for `"done" | "draft" | "discard"`, always dropping untouched unticked rows.
- **Caveat**: `stampDoneAt` matches by index. Untouched rows exist only when there is no saved entry (or ahead of a future prefill), so dropping them can't shift a saved ticked set.

## R4. Leave prompt inside a bottom sheet

- **Decision**: `BottomSheet` gains an optional `onBeforeClose?: () => boolean`. `dismiss()` (close button, swipe, backdrop, Escape) calls it first; `false` springs the sheet back to 0 and leaves it open. The drawer returns `false` and opens a second `BottomSheet` ("N sets not ticked": **Mark done**, **Keep as draft**, **Discard**) whenever the day is editable, the exercise is strength, and `pendingCount > 0`. **Save** goes through the same check.
- Choices:
  - Mark done / Keep as draft save `resolveDrawer(...)`.
  - Discard saves the remaining ticked rows, or removes the entry when none remain (or just closes when there is no entry).
  - Closing the prompt itself returns to the drawer.
- Without pending rows, closing keeps today's behaviour (an on-device draft if dirty). Save with nothing ticked or edited shows "Tick the sets you did, then save."
- **Alternatives**: an inline footer swap (rejected: the spec asks for a bottom sheet). Native `<dialog>` modals stack in the top layer, so nesting works.

## R5. List label and locked days

- **Decision**: In `ExerciseList`, a strength entry with draft sets on an editable day shows `"N not ticked"` in `text-warning` (copper) instead of the success summary. `gymEntrySummary` counts ticked sets. On a locked day, draft sets are hidden: the summary counts ticked sets only, an entry with no ticked sets shows no summary, and the locked drawer shows ticked rows only.

## R6. Morning review line

- **Decision**: `GymView` gains `earlierDrafts: { date, sets }[]` (default `[]`, newest first), filled by `loadGymView` only when `date === today`. It uses one `listEntriesInRange(today − 2, today − 1)` query, and pure `draftSetsByDay(entries)` counts unticked sets per day. The web shows the newest day once per device: localStorage `sf:draftreview:v1:<username>:<date>`. The line is "Yesterday: 3 sets not ticked · Review" (weekday name for older days). Review navigates to `?date=` and marks it seen; a dismiss button also marks it seen. The wording lives in `plain.ts`.
- **Rationale**: This adds a field to an existing route instead of a new route (Api stack is at 486/500 resources). The data is the member's own only (constitution VI).

## R7. Migration

- **Decision**: Generalise `infra/scripts/gym-volume.ts` to recompute `volumeKg`, `minutes` and `calories` per strength entry with `gymTotals`. Entries with an `aiNote` keep their AI minutes/calories and only get volume. Writes are conditional on `updatedAt` and safe to re-run. The command stays `pnpm admin gym volume-backfill` (description updated). After it, run `pnpm admin squad backfill` (stats, PRs, live raid). Ended raids are frozen and were already ticked-only.

## R8. MCP

- **Decision**: `upsert_workout_log` keeps `completed` defaulting to true. Its description gains "unticked sets are drafts and count toward nothing". No new tool.
