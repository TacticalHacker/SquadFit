---

description: "Task list for 031 Tick saves the set"
---

# Tasks: Tick saves the set

**Input**: Design documents from `/specs/031-tick-saves-set/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/drawer-sync.md, quickstart.md

**Tests**: Constitution III (lean tests): failing Vitest tests first for the new pure domain functions only (`autosaveFor`, `syncBody`, `mergeSaveResults`). No UI, copy or schema-limit tests.

**Organization**: Grouped by user story. US1 and US2 share one implementation (a tick reaches the server); US2 adds no code, only its validation.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Add the optional `unsent: z.boolean().optional()` field to `GymDraftSchema` (older drafts without it must still parse) in packages/shared/src/contracts/gym.ts
- [X] T002 [P] Add `SYNC_COPY` (`saving: "Saving…"`, `saved: "Saved"`, `unsent: "Not sent yet, kept on this phone"`, `notSent: "Not sent"`, `done: "Done"`) next to `UNTICKED_COPY` in apps/web/src/lib/plain.ts; never "failed" or "error" (FR-017)

## Phase 2: Foundational (domain rules, test-first)

- [X] T003 Write failing tests in packages/shared/test/gym-drawer.test.ts: `autosaveFor` is true for `toggleDone` and for `weight`/`setWeight`/`reps`/`setReps` on a row ticked after the action, false for an unticked-row edit and for an `equipment` change; `syncBody` drops untouched prefills and keeps own unticked rows as `completed: false`; `mergeSaveResults` sums `league.added` and `raidKg`, keeps the last `prs`/`streakDays`/`entry`, sets `rankChanged` if any save changed rank, keeps `program` from the last save with `newlyCounted`
- [X] T004 Implement `autosaveFor(prev, next, action)`, `syncBody(state)` (= `drawerToBody(resolveDrawer(state, "draft"))`) and `mergeSaveResults(a | null, b)` in packages/shared/src/domain/gym-drawer.ts and export them from the package index; make T003 pass

**Checkpoint**: `pnpm --filter @calci/shared exec vitest run test/gym-drawer.test.ts` green.

## Phase 3: User Story 1 - A tick is saved without a Save tap (P1) 🎯 MVP

**Goal**: Ticking, unticking or editing a ticked set saves the exercise for the day; **Done** replaces Save for strength.

**Independent Test**: Tick one set, reload without tapping anything else: the set is saved and counted (quickstart steps 2–3).

- [X] T005 [P] [US1] Add `saveDraft(..., opts?: { unsent?: boolean })` and `isUnsent(storage, username, date, exerciseId)` in apps/web/src/lib/gym-draft.ts (write `unsent: true` only when asked; plain saves drop the flag)
- [X] T006 [US1] Create `useGymSync` in apps/web/src/lib/gym-sync.ts per contracts/drawer-sync.md: `schedule(state)` (800 ms timer), `flush(state)`, one save in flight with an `again` follow-up, skip a body equal to `lastSentBody`, calls through `send()`, `status` (`idle|saving|saved|unsent|refused`), `session()` via `mergeSaveResults`, `latestEntry`; disabled when `enabled` is false
- [X] T007 [US1] In apps/web/src/components/gym-drawer.tsx: after each `dispatch`, call `sync.schedule(next)` when `autosaveFor(prev, next, action)` and the day is editable and the exercise is strength; keep `baseUpdatedAt` at the latest server `updatedAt`; clear the on-device draft after a successful save
- [X] T008 [US1] In apps/web/src/components/gym-drawer.tsx: strength main button reads `SYNC_COPY.done`; Done = 025 prompt when `pendingCount > 0`, else `sync.flush(state)` (only if the body differs) and close without waiting; the prompt's choices flush `resolveDrawer(state, choice)` then close; cardio keeps **Save** and `finish()` unchanged (FR-007)
- [X] T009 [US1] In apps/web/src/components/gym-drawer.tsx: every close path (`close`, swipe/Escape via `onBeforeClose`) flushes a waiting change before closing; the "Unusual jump" banner uses `sync.latestEntry ?? exercise.entry` and shows only when nothing is waiting to send; **Looks right** uses that entry's `updatedAt` (research R8)

**Checkpoint**: quickstart steps 2, 3, 7 and 8 pass.

## Phase 4: User Story 2 - The squad sees training while it happens (P1)

**Goal**: Another member sees "trained today" / "training now" within 60 s of the first tick.

**Independent Test**: quickstart step 4 with two accounts.

- [X] T010 [US2] Verify (no code change expected) that `saveGymEntry` → `refreshSquadStats` stamps `doneAt` on the newly ticked set and `lastDone` within the save, by reading services/api/src/lib/gym-save.ts and services/api/src/lib/squad-stats.ts; record the result in specs/031-tick-saves-set/quickstart.md step 4

## Phase 5: User Story 3 - One calm summary instead of a stream of toasts (P2)

**Goal**: Quiet status in the drawer; one toast and one refresh on close.

**Independent Test**: Tick three sets with one PR, close: exactly one toast with one PR and the summed points (quickstart step 3).

- [X] T011 [US3] Split `onSaved` in apps/web/src/components/gym-screen.tsx into `onSynced(result)` (replace that exercise's `entry`, `summary`, `editable`; no toast, no refresh) and `onSessionEnd(merged | null)` (toast via `prToast`/`leagueToast`/`programToast`, `emitSaved({ raidKg })`, one `router.refresh()`); pass both to `GymDrawer`; cardio's explicit Save calls `onSynced` then `onSessionEnd(result)`
- [X] T012 [US3] In apps/web/src/components/gym-drawer.tsx: show the sync status line (`SYNC_COPY.saving` / `saved` / `unsent`) above the main button in the existing fixed-height footer area with `aria-live="polite"`; call `onSessionEnd(sync.session())` exactly once when the drawer closes

## Phase 6: User Story 4 - No signal never loses or blocks a set (P2)

**Goal**: Offline ticks stay on the phone, say "not sent", and send when back online.

**Independent Test**: quickstart steps 5 and 6.

- [X] T013 [US4] In apps/web/src/lib/gym-sync.ts: on a `NETWORK` result write the draft at once with `unsent: true`, set `status` to `unsent`, and retry the latest state on window `online` and on `visibilitychange` to visible while mounted; on any other failure set `refused`, stop automatic saves and report through `onRefused` (the drawer shows the message; `DAY_LOCKED` locks the drawer)
- [X] T014 [US4] In apps/web/src/components/gym-drawer.tsx: when the drawer opens from a draft with `unsent: true` on an editable day, `flush` it once on mount
- [X] T015 [P] [US4] In apps/web/src/components/exercise-list.tsx and apps/web/src/components/gym-screen.tsx: rows whose draft is unsent show `SYNC_COPY.notSent` instead of "Draft" (read with `isUnsent`, re-read on draft changes through the existing `subscribeDrafts` store)

## Phase 7: Polish & Cross-Cutting

- [X] T016 Update CLAUDE.md (Gym logger and Unticked sets sections): tick saves, Done, grouped saves, one toast/refresh on close, "Not sent" drafts
- [X] T017 Run `pnpm check` and fix anything it reports
- [X] T018 Walk quickstart.md manually where an environment is available; otherwise note in the PR that the drawer was not exercised in a browser

## Dependencies & Execution Order

- Phase 1 → Phase 2 → US1 (T005–T009) → US3 (T011–T012) and US4 (T013–T015) → Polish.
- US2 (T010) needs only US1.
- US3 and US4 both edit gym-drawer.tsx and gym-sync.ts: do them one after the other.

## Parallel Opportunities

- T001 and T002 (different packages).
- T005 alongside T003/T004 (web lib vs shared domain).
- T015 alongside T013/T014 (list vs sync engine), once T005 exists.

## Implementation Strategy

MVP = Phases 1–3 (US1): ticks reach the server and Done closes. US2 then holds with no code. Add US3 so the toasts stay calm, then US4 for the offline path, then polish. Each phase ends with `pnpm check` green.
