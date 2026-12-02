# Tasks: Catch unticked sets

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/gym-view.md](contracts/gym-view.md)

**Tests**: lean (constitution III): new or changed pure domain rules only, one happy path plus the rejections that matter. No UI tests.

## Phase 1: Setup

None. Existing monorepo, no new dependencies.

## Phase 2: Foundational

- [X] T001 Add `earlierDrafts: z.array(z.object({ date: DateSchema, sets: z.number().int().positive() })).default([])` to `GymViewSchema` in packages/shared/src/contracts/gym.ts (and make `buildGymView` callers compile: default `[]` where a `GymView` is built in packages/shared/src/domain and services/api/src)

## Phase 3: User Story 1 — Drafts never count (P1) 🎯 MVP

**Goal**: unticked sets add nothing to minutes, calories, volume, the muscle map or anything downstream. History is corrected by the migration.
**Independent test**: save 3 sets with 1 ticked. The day shows 2.5 min / 15 kcal and that set's volume only.

- [X] T002 [US1] Update the `gymTotals` test to expect minutes/calories from ticked sets only (1 of 3 ticked → 3 min rounded from 2.5, 15 kcal; none ticked → 0/0/0) in packages/shared/src/domain/gym.test.ts (find the existing gymTotals test file with `grep -rl gymTotals packages/shared/src`)
- [X] T003 [US1] Change `gymTotals` in packages/shared/src/domain/gym.ts: `minutes = Math.round(ticked * MINUTES_PER_SET)`, `calories = ticked * KCAL_PER_SET`; update its doc comment (feature 025 reverses 006 clarification 1)
- [X] T004 [P] [US1] `dayMuscleLoad` counts only `completed && reps >= 1` sets in packages/shared/src/domain/muscle-map.ts (update the comment; adjust an existing muscle-map test only if it asserts unticked sets count)
- [X] T005 [P] [US1] Extend `backfillGymVolume` in infra/scripts/gym-volume.ts to recompute `volumeKg`, `minutes`, `calories` for strength entries with `gymTotals`. Entries with `aiNote` get volume only. Update only when a value differs, conditional on `updatedAt`. Return counts only.
- [X] T006 [P] [US1] Update the `gym volume-backfill` help text in infra/scripts/admin.ts ("feature 023/025: stored volume, minutes and calories from ticked sets only")
- [X] T007 [P] [US1] Append "Unticked sets (completed: false) are drafts and count toward nothing." to the `upsert_workout_log` description in services/api/src/lib/mcp/writes.ts

## Phase 4: User Story 2 + 3 — Leave prompt, untouched prefills never saved (P1)

**Goal**: edited unticked rows trigger the "N sets not ticked" sheet; untouched prefills are dropped silently.
**Independent test**: quickstart steps 2–3.

- [X] T008 [US2] Tests first for `pendingCount` and `resolveDrawer` in packages/shared/src/domain/gym-drawer.test.ts:
  - Prefilled rows from `last` are untouched, `pendingCount` 0, and `resolveDrawer(...,"draft")` gives no rows.
  - Editing a row's weight makes `pendingCount` 1.
  - `"done"` ticks it, `"discard"` drops it but keeps ticked rows.
  - A row without `touched` (old draft) counts as pending.
- [X] T009 [US2] In packages/shared/src/domain/gym-drawer.ts:
  - Add `touched?: boolean` to `DrawerRow`.
  - `initDrawer` sets `touched: true` for entry rows and `false` for rows from `last`/defaults.
  - The reducer sets `touched: true` on weight/setWeight/reps/setReps/toggleDone; `addSet` rows are `touched: true`.
  - Export `pendingCount(state)` (rows `!completed && touched !== false`) and `resolveDrawer(state, choice: "done" | "draft" | "discard"): DrawerState`. Untouched unticked rows are always dropped; for pending rows, done → completed, draft → kept, discard → dropped.
  - Export `UntickedChoice`.
- [X] T010 [P] [US2] Add optional `onBeforeClose?: () => boolean` to `BottomSheet` in apps/web/src/components/bottom-sheet.tsx. `dismiss()` calls it first; on `false` it springs back to 0 and stays open (covers SheetClose, swipe, backdrop, Escape).
- [X] T011 [US2] In apps/web/src/components/gym-drawer.tsx:
  - Pass `onBeforeClose` to the sheet: when editable, strength and `pendingCount(state) > 0`, open the prompt and return false.
  - The prompt is a nested `BottomSheet` with title `untickedTitle(n)` and three buttons: Mark done (primary `buttonClass`), Keep as draft (`secondaryButtonClass`), Discard (`dangerLinkClass`).
  - Each choice resolves rows with `resolveDrawer`. With rows left it saves via `saveGymEntry(date, id, drawerToBody(resolved))`. With none left it calls `removeGymEntry` when there is an entry, else clears the on-device draft and closes.
  - "Keep as draft" with `!state.dirty` just closes.
  - **Save** runs the same check first. Save with no rows left and no entry shows the error "Tick the sets you did, then save."
  - Closing the prompt returns to the drawer.
- [X] T012 [US2] On a locked day the drawer shows ticked rows only: filter entry rows to `completed` in `freshState` when `!editable` in apps/web/src/components/gym-drawer.tsx
- [X] T013 [P] [US2] Add wording to apps/web/src/lib/plain.ts:
  - `untickedTitle(n)` → "1 set not ticked" / "N sets not ticked".
  - `UNTICKED_COPY` = { body: "Only ticked sets count.", done: "Mark done", draft: "Keep as draft", discard: "Discard", nothingToSave: "Tick the sets you did, then save." }.

## Phase 5: User Story 4 — "N not ticked" on the Gym list (P2)

- [X] T014 [US4] In apps/web/src/components/exercise-list.tsx:
  - `gymEntrySummary` counts ticked sets.
  - Add an `editable` prop. On an editable day, a strength entry with draft sets shows `notTickedLabel(n)` ("2 not ticked") in `text-warning` instead of the success summary. On a locked day, an entry with 0 ticked sets shows no summary.
  - Pass `editable` from apps/web/src/components/gym-screen.tsx.
- [X] T015 [P] [US4] Add `notTickedLabel(n)` to apps/web/src/lib/plain.ts

## Phase 6: User Story 5 — Morning review (P3)

- [X] T016 [US5] Tests first for `draftSetsByDay(entries)` in packages/shared/src/domain/gym-drafts.test.ts: counts unticked sets of strength gym entries per date, newest first; skips days with 0 and non-gym/cardio entries
- [X] T017 [US5] Implement `draftSetsByDay` in packages/shared/src/domain/gym-drafts.ts and export it from the shared index
- [X] T018 [US5] In `loadGymView` (services/api/src/lib/gym-view-loader.ts), when `date === ctx.today`, add `deps.workouts.listEntriesInRange(userId, addDays(today, -EDIT_WINDOW_DAYS), addDays(today, -1))` to the parallel reads and set `earlierDrafts: draftSetsByDay(...)`; otherwise `[]`
- [X] T019 [P] [US5] Create apps/web/src/lib/draft-review.ts: `reviewSeen(username, date)` / `markReviewSeen(username, date)` on localStorage key `sf:draftreview:v1:<username>:<date>`, guarded like gym-draft, read via `useSyncExternalStore`
- [X] T020 [US5] In apps/web/src/components/gym-screen.tsx, on today and editable, show one line for `view.earlierDrafts[0]` unless seen: `draftReviewLine(dayLabel, n)` + **Review** (marks seen, `router.push('/workouts/gym?date=<date>')`) + dismiss icon (marks seen). Use `noticeWarnClass`.
- [X] T021 [P] [US5] Add `draftReviewLine(day, n)` ("Yesterday: 3 sets not ticked") to apps/web/src/lib/plain.ts; day label "Yesterday" for today − 1, else the weekday name

## Phase 7: Polish

- [X] T022 Update CLAUDE.md with a "Unticked sets (feature 025)" section (rule, touched rows, prompt, `earlierDrafts`, rollout: deploy → `pnpm admin gym volume-backfill` → `pnpm admin squad backfill`), and fix the feature 018 muscle-map and 023 gym-volume lines that say every set counts
- [X] T023 Run `pnpm check` from the repo root and fix failures

## Dependencies

- T001 before T018/T020.
- US1 (T002–T007) has no dependency on the other stories.
- US2: T009 → T011/T012; T010 → T011.
- US4 needs nothing from US2.
- US5: T016 → T017 → T018 → T020.
- T022–T023 last.

## Parallel examples

- US1: T004, T005, T006, T007 together after T003.
- US2: T010 and T013 alongside T008/T009.
- US5: T019 and T021 alongside T016–T018.

## Implementation strategy

MVP = US1 (the data fix): deploy and run the migration. Then US2+US3 (prompt), US4 (label), US5 (morning line).
