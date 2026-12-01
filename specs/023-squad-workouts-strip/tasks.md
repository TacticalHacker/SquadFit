# Tasks: Squad on the Workouts Screen

**Input**: Design documents from `specs/023-squad-workouts-strip/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/api.md, quickstart.md

**Tests**: Domain logic is test-first (constitution III, lean: a few cases per rule). Handler tests use the fakes in `services/api/test/fakes.ts`.

## Phase 1: Setup

- [X] T001 Confirm constitution 2.9.0 (principle VI amendment for this feature) is in `.specify/memory/constitution.md`; no other setup needed

## Phase 2: Foundational (blocking)

- [X] T002 [P] Add `showTrainingNow: z.boolean().default(false)` to `SquadSettingsSchema`, and optional `showTrainingNow` / `trainingPromptAnswered` (booleans, "absent = unchanged") to `SquadSettingsInputSchema`; update `DEFAULT_SQUAD_SETTINGS` in `packages/shared/src/contracts/squad.ts`
- [X] T003 Store and read `showTrainingNow` / `trainingPromptAnswered` (absent = false) in `services/api/src/lib/profile-repo.ts` (`fromItem`, `squadSettingsOf`, `setSquadSettings` SET only when present) and the fake profile repo in `services/api/test/fakes.ts`
- [X] T004 [P] Add `doneAt?: string` to the stored set type (gym repo item type in `services/api/src/lib/gym-repo.ts` and the `SquadEntry`/`RaidEntry` set shapes in `packages/shared/src/domain/squad.ts`), never in `GymEntryPut`

## Phase 3: User Story 5 – Day volume counts only ticked sets (P1, ships first)

**Goal**: stored and previewed gym volume = Σ weight × reps of ticked sets. **Independent test**: save 6 sets with 2 ticked; volume equals the 2.

- [X] T005 [US5] Test first in `packages/shared/test/gym.test.ts`: `gymTotals` volume counts only `completed` sets; minutes and calories still count every set
- [X] T006 [US5] Change `gymTotals(sets: { reps; weightKg; completed }[])` in `packages/shared/src/domain/gym.ts`; fix callers (`gym-drawer.ts` `drawerTotals`, `services/api/src/lib/gym-save.ts`) and any typecheck fallout
- [X] T007 [US5] Add `pnpm admin gym volume-backfill` in `infra/scripts/admin.ts`: scan gym strength entries, recompute `volumeKg` with `gymTotals`, update only when different (conditional on `updatedAt`), print the count; safe to re-run; never print names/sets

## Phase 4: User Story 1 – See today's squad (P1)

**Goal**: the avatar strip on both Workouts tabs, today only. **Independent test**: quickstart step 2.

- [X] T008 [US1] Test first in `packages/shared/test/squad.test.ts`: `buildMemberStats` sets `lastWorkoutDate` (latest workout day) and `lastDone = { at, date }` from strength-set `doneAt` and cardio/activity `createdAt`, counting only times whose `localDate(at, tz)` equals the entry date (needs timezone in `BuildOptions`)
- [X] T009 [US1] Implement `lastWorkoutDate` and `lastDone` on `SquadStats` in `packages/shared/src/domain/squad.ts`; pass `timezone` from `services/api/src/lib/squad-stats.ts`; `toStats` in `squad-repo.ts` reads absent as null
- [X] T010 [P] [US1] Test first then implement `packages/shared/src/domain/squad-pulse.ts`: `TRAINING_NOW_MINUTES = 45`, `memberPulse(profile-ish, stats, now)` → `{ trainedToday, trainingNow, lastAt }`, `orderPulse` (you; training now latest first; trained today latest first; not yet by name); tests in `packages/shared/test/squad-pulse.test.ts`
- [X] T011 [P] [US1] Add strict `SquadPulseSchema` in `packages/shared/src/contracts/squad-pulse.ts` per `contracts/api.md` (no times, timezone, username, calories, weight, targets); export from the package index
- [X] T012 [US1] Implement `GET /squad/pulse` in `services/api/src/handlers/squad-pulse-get.ts` (profiles via `listCommunity` filtered by `visibleTo`, `batchGetStats`, ordered members, `you.askTrainingNow`, `raid: null` until US2); add the case to `services/api/src/handlers/squad-raids.ts`
- [X] T013 [US1] Handler test `services/api/test/squad-pulse.test.ts`: hidden member absent for others, present for self; order; trainedToday by member timezone; no forbidden fields
- [X] T014 [US1] Route `GET /squad/pulse` on `squadRaidsFn` in `infra/lib/api-stack.ts` (reuse one integration for `/squad/raids` and `/squad/pulse`)
- [X] T015 [P] [US1] Wording in `apps/web/src/lib/plain.ts`: `trainedTodayLine(n, m)` ("3 of 5 trained today" / "Whole squad trained today"); test in `apps/web/src/lib/plain.test.ts`
- [X] T016 [US1] Server Action `loadSquadPulse()` in `apps/web/src/server/actions/squad.ts`; `apps/web/src/lib/saved-event.ts` (`emitSaved({ raidKg })`, `onSaved`)
- [X] T017 [US1] `apps/web/src/components/squad-strip.tsx` (client): avatars ≤ 6 + "+N", ring filled/grey (pulsing for training now), text link to `/squad`, avatar links to `/squad/today#member-<id>`, hidden avatar row when only the viewer; polls every 60 s while visible, refetches on visibility and on `sf:saved`; ring fill transition (colour only, reduced-motion safe)
- [X] T018 [US1] Render the strip under `DayStrip` when `view.date === view.today` in `apps/web/src/app/(app)/workouts/gym/page.tsx` and `apps/web/src/app/(app)/workouts/page.tsx` (initial pulse fetched in parallel, failure → no strip)
- [X] T019 [US1] Emit `sf:saved` after gym save/remove in `apps/web/src/components/gym-screen.tsx` (with `raidKg`) and after activity changes in `apps/web/src/components/workout-checklist.tsx`
- [X] T020 [US1] Add `id="member-<userId>"` anchors (with scroll margin) to the cards and rest-day rows of `apps/web/src/app/(app)/squad/today/page.tsx`

## Phase 5: User Story 2 – Raid pace (P1)

**Goal**: live raid block with today's target. **Independent test**: quickstart step 4.

- [X] T021 [US2] Test first in `packages/shared/src/domain/raid.test.ts`: `raidContribution` returns `dayKg`; `raidToday(contributions, raid, today)` → `{ todayKg, beforeKg }` with the cap applied from the end; `raidDayTarget` = max(0, target − before) ÷ days left incl. today; `done` when today ≥ target or target reached
- [X] T022 [US2] Implement in `packages/shared/src/domain/raid.ts`; store `dayKg` (absent = `{}`) in `services/api/src/lib/raid-repo.ts` + fake, and in `refreshRaids` (`raid-refresh.ts`, also treat a `dayKg` change as a change)
- [X] T023 [US2] Fill `raid` in the pulse (live raid only; split per the card's visibility rule, `othersKg`) in `squad-pulse-get.ts`; extend the handler test
- [X] T024 [P] [US2] Wording in `plain.ts`: `raidTonnes(kg)` ("6.5 / 120 t"), `raidTodayLine` ("Today 6.5 / 8 t · 15 days left", "1 day left"), "Today's share done"
- [X] T025 [US2] Raid block in `squad-strip.tsx`: name, compact `RaidSplitBar`, tonnes, line 2 (accent when done), link to `/squad#raid`, "+x kg" label for 2 s after an own save with `raidKg > 0`; add `id="raid"` on the card in `apps/web/src/components/raid-card.tsx`

## Phase 6: User Story 3 – Training now (P2)

**Goal**: opt-in 45-minute signal. **Independent test**: quickstart step 3.

- [X] T026 [US3] Test first in `packages/shared/test/gym.test.ts`: `stampDoneAt(prev, next, nowIso)` keeps `doneAt` for still-ticked sets, stamps newly ticked, drops unticked
- [X] T027 [US3] Implement `stampDoneAt` in `packages/shared/src/domain/gym.ts`; use it in `saveGymEntry` (`services/api/src/lib/gym-save.ts`) before the put
- [X] T028 [US3] `PUT /me/squad` (`services/api/src/handlers/me-squad-put.ts`) accepts `showTrainingNow` / `trainingPromptAnswered`; `OwnProfile.squad.showTrainingNow`; test in an existing me-squad test or `squad-pulse.test.ts` (setting off → never training now; on → within 45 min only; yesterday's save never)
- [X] T029 [P] [US3] Wording in `plain.ts`: `trainingNowLine(names)` ("Amit is training now", "Amit and Nikhil are training now", "Amit +2 are training now"), prompt copy
- [X] T030 [US3] Strip: training line (never the viewer; tap → first named member's anchor), pulsing ring (reduced-motion: static accent ring), one-time prompt card with **Turn on** / **Not now** via Server Action `answerTrainingPrompt(on)` in `apps/web/src/server/actions/squad.ts`
- [X] T031 [US3] Settings → Squad switch "Show squad when I'm training" in the existing squad settings form component under `apps/web/src/components/` (keep the field when saving other squad settings)

## Phase 7: User Story 4 – Raid contribution breakdown (P2)

**Goal**: unranked contributor list + count on the raid card. **Independent test**: quickstart step 5.

- [X] T032 [US4] Extend `RaidCardSchema` in `packages/shared/src/contracts/raids.ts`: `split.segments[].todayKg`, `stillToContribute: number | null`, `today: { kg, targetKg, done } | null`
- [X] T033 [US4] Fill them in `services/api/src/lib/raid-view.ts` (`buildRaidCard`: eligible visible members with 0 counted kg, respecting `lateJoiners`); extend `services/api/test/raids.test.ts` (hidden never counted or named)
- [X] T034 [P] [US4] Wording in `plain.ts`: `stillToContributeLine(n)` ("1 member still to contribute", "3 members still to contribute"), contributor row copy (`(you)`, "+x kg today")
- [X] T035 [US4] `apps/web/src/components/raid-card.tsx`: replace the "You:" line with the contributor list (first-contributed order, avatar, name, kg, today kg, viewer's own % only), the count line, rows link to `/squad/<id>`; keep the old line when contributors are off
- [X] T036 [US4] `apps/web/src/components/raid-split-bar.tsx`: minimum 4 px per visible segment and a compact variant for the strip

## Phase 8: Polish

- [X] T037 Update `CLAUDE.md` with a "Squad on Workouts (feature 023)" section (pulse route, stats fields, `doneAt`, setting, backfill, rollout: deploy → `pnpm admin squad backfill` → `pnpm admin gym volume-backfill`)
- [X] T038 Run `pnpm check` and `pnpm synth`; fix failures; confirm Api stack resource count < 500

## Dependencies

- Phase 2 before all stories. US5 is independent (ship first). US1 before US2 and US3 (strip component, route). US4 depends on T022 (`dayKg`) only.
- Parallel: T002/T004; T010/T011/T015; T024 with T021–T023; T029; T034 with T032–T033.

## Implementation strategy

MVP = US5 + US1 (correct volume, squad avatars). Then US2 (raid pace), US4 (breakdown), US3 (training now + setting), matching the source rollout order.
