# Tasks: Squad Programs

**Input**: Design documents from `/specs/027-squad-programs/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/api.md, quickstart.md

**Tests**: lean-test rule (constitution III): failing tests first for the new pure domain module (`program.test.ts`, including the spec's 6 worked examples), plus one handler test for join rules, one for card privacy, and the stack resource count. No UI, copy or schema tests.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Amend constitution principle VI with the research R14 sentence ("A squad program (feature 027) may show signed-in members, for each member visible on the leaderboard who joined it: that they joined, their counted-day count, whether today counted, milestones reached and whether they cleared, in join order and never ranked or sorted by progress; hidden members appear only in unnamed counts. The counted yes/no and counts are derived from the member's food logs, workouts and steps whatever their nutrition and step sharing settings, and reveal no other food or step figure. A member's program goal, weight, weight change, food and calories are never shown to other members."), bump to 2.11.0 with a Sync Impact Report entry and Last Amended 2026-12-07 in .specify/memory/constitution.md

## Phase 2: Foundational (blocking)

- [X] T002 Write failing tests in packages/shared/src/domain/program.test.ts for:
  - `programStatus`: S−1 upcoming, S live, S+L−1 live, S+L settling, S+L+2 ended, in the squad timezone; draft without `publishedAt`; cancelled.
  - `memberWindow`/`clearTarget`: join day 1 of 30 with `clearDays` 20 → 20; join day 5 → `ceil(20 × 26 / 30)` = 18.
  - `dayResult` with checks `{ meals: { min: 2 }, moved: true }`:
    - lunch + dinner + workout day counts;
    - 3 meals, no workout, 6,200 of an 8,000 goal → not counted, open = `moved`;
    - a pending photo meal counts as logged;
    - 4,000 vs 1,200 kcal on otherwise identical days → identical results;
    - meals only, never moving → never counts.
  - `protein` check without a confirmed target never passes.
  - `steps` check with null steps fails.
  - `openChecks` + `mealsNeeded`.
  - `mergeCounted` replaces only edit-window dates.
- [X] T003 Implement packages/shared/src/domain/program.ts and export it from packages/shared/src/index.ts:
  - Types: `ProgramChecks`, `ProgramGoal`, `ProgramStatus`, `CheckId`, `DayFacts`, `DayResult`.
  - Functions: `programStatus(program, now, squadTz)`, `programEndDate`, `programDay`, `joinUntil` (S+6), `memberWindow(joinDate, program)`, `clearTarget(clearDays, windowDays, lengthDays)` = ceil, `dayResult(checks, facts)`, `openChecks`, `mergeCounted(prev, fresh, editDates)`.
  - Constants: `PROGRAM_JOIN_DAYS = 7`, `PROGRAM_SETTLE_DAYS = 2`, `PROGRAM_MAX_UPCOMING = 3`.
- [X] T004 [P] Create strict zod schemas in packages/shared/src/contracts/program.ts, exactly per contracts/api.md, and export them: `ProgramChecksSchema` (`meals.min` int 1–5, `steps.min` int 1000–50000, ≥ 1 key), `ProgramGoalSchema` (`lose.kg` 0.5–10 in 0.5 steps | protein | habit), `ProgramInfoSchema`, `ProgramMemberRowSchema` (people only via `SquadMemberSchema`), `WeekSummarySchema`, `ProgramCardResponseSchema`, `ProgramMeRequestSchema` (discriminated `action` join/goal/leave), `ProgramInputSchema`, `AdminProgramActionSchema` (edit/publish/cancel/delete with `expectedUpdatedAt`), `AdminProgramListSchema`.
  - `ProgramInputSchema` limits: name 1–40, pitch ≤ 200, `lengthDays` int 7–60, sections 1–8 of `{ title ≤ 60, body ≤ 2000 }`, `weekFocus` items ≤ 80, `suggestedTargets` kcal 1000–5000 and protein 20–400 or null.
- [X] T005 Create `ProgramRepo` in services/api/src/lib/program-repo.ts with:
  - `getProgram`; `listPrograms` (gsi1 `SQUADPROGRAMS#global`, gsi1sk `<startDate>#<programId>`); `putProgram` conditional on `updatedAt`; `deleteProgram`.
  - `getMembership`; `listMemberships(userId)` (`USER#<sub>` begins_with `PROGRAM#`); `listJoined(programId)` (gsi1 `PROGRAMMEMBERS#<programId>`, gsi1sk `<joinedAt>#<sub>`).
  - `putMembership`, conditional on `version` with gsi1 attributes only while not left.
  - Ids `pg-<yyyyMMdd>-<6 base36>`.

  Add `programs` to `Deps` in services/api/src/lib/deps.ts and an in-memory fake in services/api/test/fakes.ts.
- [X] T006 [P] Add feed kinds `program_joined`, `program_milestone`, `program_cleared` (payload `{ programId, name, days? }`) to packages/shared/src/contracts/squad.ts. Make the feed diff in services/api/src/lib/squad-stats.ts also leave `prog#` event ids alone (next to `lgpass#`/`lgchamp#`/`title#`).

**Checkpoint**: domain tests pass; contracts, repo and fakes compile.

## Phase 3: User Story 1 – Discover and join a program (P1) 🎯 MVP

**Goal**: admins publish a program; members see it on Squad and Workouts, join with a private goal, change it or leave.
**Independent test**: quickstart manual steps 1–3; join-rule handler test.

- [X] T007 [US1] Add failing tests to packages/shared/src/domain/program.test.ts, then implement the functions in packages/shared/src/domain/program.ts:
  - `validateProgram(input, existing, squadToday)`: start ≥ squad today and ≤ +90 days; `clearDays` in `ceil(L/2)…L`; `weekFocus` ≤ ceil(L/7); publish rejects date overlap with another published, non-cancelled program and a 4th upcoming.
  - `lockedProgramChanges`: once live or settling, `startDate`/`lengthDays`/`checks`/`clearDays` are locked; ended or cancelled is read-only.
  - `defaultClearDays(L)` = ceil(2L/3).
  - `canJoin(program, status, squadToday, memberships)` → ok | `JOIN_CLOSED` | `IN_PROGRAM`.
- [X] T008 [US1] Implement services/api/src/lib/program-admin.ts: `createProgram` (draft, `createdBy`/`At`), `editProgram`, `publishProgram`, `cancelProgram`, `deleteProgram` (draft/upcoming only; also deletes memberships and their `prog#<id>#joined` feed items). Optimistic lock via `expectedUpdatedAt` → 409 `STALE`; rule breaks → 409 `PROGRAM_RULE` with `fields`.
- [X] T009 [US1] Create admin handlers and dispatch them, with `requireAdmin` (403 `FORBIDDEN`):
  - services/api/src/handlers/admin-programs-get.ts
  - services/api/src/handlers/admin-programs-post.ts
  - services/api/src/handlers/admin-program-put.ts (action edit/publish/cancel/delete)

  Dispatch by `routeKey` in services/api/src/handlers/admin-raids.ts.
- [X] T010 [US1] Implement `joinProgram` / `changeGoal` / `leaveProgram` in services/api/src/lib/program.ts per research R10:
  - Join: `joinDate` = max(S, member-local today), kept on rejoin. A protein goal needs a confirmed target or `targets`/`useSuggestedTargets`, applied through the existing `setTargets` then `safeRefreshProtein` (422 `PROTEIN_TARGET_REQUIRED`). Set gsi1 while joined. Post `prog#<id>#joined` for leaderboard-visible members.
  - Leave: set `leftAt`, remove gsi1, delete all `prog#<id>#` feed items (stickers kept).
  - Join and leave are idempotent; errors per contracts/api.md.
- [X] T011 [US1] Implement `loadProgramCard(viewerId, programId?, deps)` in services/api/src/lib/program.ts:
  - Picks the current program, never a cancelled one (live/settling, else nearest upcoming, else ended ≤ 7 days); drafts only for admins with `?id=`.
  - Builds `ProgramInfo` and `squad` (`joined`/`showedUpToday` include hidden members; `members` = visible only, join order, `todayCounted` from each member's own local today).
  - Builds `you` (join state, `canJoin`/`joinBlockedBy`, goal, window, target, counted, milestones, cleared).
  - Leaves `today`/`weeks`/`goalProgress` empty until US2/US4.
- [X] T012 [US1] Create services/api/src/handlers/squad-program-get.ts (`GET /squad/program?id=`) and services/api/src/handlers/me-program-put.ts (`PUT /me/program`); dispatch both by `routeKey` in services/api/src/handlers/squad-raids.ts.
- [X] T013 [US1] In infra/lib/api-stack.ts, add exactly 5 routes on existing integrations:
  - `GET /squad/program` and `PUT /me/program` on `squadRaidsMore`;
  - `GET /admin/programs`, `POST /admin/programs`, `PUT /admin/programs/{programId}` on `adminRaidsIntegration`.

  Add an assertion that the Api stack template has ≤ 500 resources in infra/test/stacks.test.ts.
- [X] T014 [P] [US1] Handler test in services/api/test/programs.test.ts covering:
  - join while upcoming;
  - join on S+6 allowed, S+7 → `JOIN_CLOSED`;
  - a second program → `IN_PROGRAM`;
  - protein goal with no target → 422, and with `targets` → targets confirmed;
  - leave removes the member from `listJoined` and their feed items;
  - a non-admin calling the admin routes → 403.
- [X] T015 [P] [US1] Add `PROGRAM_COPY` and formatters (`programStartLine`, `programJoinLine`, `joinTargetLine` e.g. "Join now: 18 of 26 days to clear", `goalLabel`, `checksLine` e.g. "Log 2 meals and move (a session or your step goal)") to apps/web/src/lib/plain.ts. Never use "missed", "failed" or "broken".
- [X] T016 [US1] Create Server Actions `joinProgram`, `changeProgramGoal`, `leaveProgram`, `loadProgram` and admin `createProgram`, `updateProgram` (edit/publish/cancel/delete), each calling `refresh()` after writes, in apps/web/src/server/actions/programs.ts.
- [X] T017 [US1] Create apps/web/src/components/program-join-sheet.tsx (`BottomSheet`):
  - goal chips Lose weight (kg stepper 0.5–10, 0.5 steps) / Hit protein / Build the habit;
  - inline protein target confirm when needed;
  - "Use the program's targets" toggle, off by default, shown only with `suggestedTargets`;
  - confirm button = `buttonClass`.
- [X] T018 [US1] Create apps/web/src/components/program-card.tsx: upcoming state (name, start, length, "N in", Join) and joined/upcoming state ("You're in · starts in N days"), linking to the program page, using form-bits classes.
- [X] T019 [US1] Create the program page apps/web/src/app/(app)/squad/programs/[programId]/page.tsx (Suspense): pitch, "How it works" (`checksLine`, clear target), guideline sections as plain text (no `dangerouslySetInnerHTML`), the current week's focus banner, member avatars, Join / Change goal / Leave (confirm sheet), and "Joining closed · next time!" past `joinUntil`.
- [X] T020 [US1] Show `ProgramCard` on apps/web/src/app/(app)/squad/page.tsx after `RivalCard` (it fetches `GET /squad/program`).
- [X] T021 [US1] Add the pulse teaser: extend `SquadPulseSchema` with `program` per contracts/api.md in packages/shared/src/contracts/squad-pulse.ts, fill it in services/api/src/handlers/squad-pulse-get.ts (upcoming name/start/joined, null after `joinUntil` when not joined), and render a one-line link in apps/web/src/components/squad-strip.tsx.
- [X] T022 [US1] Create admin UI: apps/web/src/components/admin-programs.tsx (list with status and joined count; form with name, pitch, start date, length, checks, clear days defaulting to ceil(2L/3), sections editor, week focus lines, suggested targets, Save draft / Publish / Cancel / Delete, `PROGRAM_RULE` field errors), apps/web/src/app/(app)/settings/admin/programs/page.tsx, and a link from apps/web/src/app/(app)/settings/admin/page.tsx. `notFound()` unless `me.isAdmin`. *(Built as a **Programs** tab of the existing admin panel, `/settings/admin?tab=programs`, which already does the `notFound()` check, instead of a separate page.)*

**Checkpoint**: a program can be published, joined, changed and left; the card and the Workouts teaser show it.

## Phase 4: User Story 2 – Progress with zero extra logging (P1)

**Goal**: counted days derived on every existing write; today's open checks; calendar; toast.
**Independent test**: quickstart manual steps 4–5; domain worked examples 1–3 and 5–6.

- [X] T023 [US2] Add failing tests to packages/shared/src/domain/program.test.ts, then implement `milestoneChanges(prev, counted, target, today, lengthDays)` in packages/shared/src/domain/program.ts:
  - first `d7`/`d14` dates (`d14` skipped when L < 14);
  - `clearedAt` set once at counted ≥ target and kept after a removal (worked example 5);
  - returns `{ milestones, clearedAt, feedAdd: moment[], feedRemove: moment[] }`, where d7/d14 are removed when no longer true and not cleared.
- [X] T024 [US2] Implement `buildDayFacts(dates, food, workouts, activity, profile)` (distinct meals incl. pending photos, workout day via the `squad.ts` rule, steps, step goal, `proteinByDay`, confirmed target) and `refreshProgram(userId, deps)` in services/api/src/lib/program.ts:
  1. Find the active membership: not left, program live or settling.
  2. Read food, workouts and activity for [today−2, today] ∩ window (full window on join, rejoin or late join).
  3. Run `dayResult` → `mergeCounted` → `milestoneChanges`.
  4. Put conditionally on `version` (one retry).
  5. Add/delete `prog#<id>#d7|d14|cleared` feed items for visible members; when the member is now hidden from the leaderboard, delete all their `prog#<id>#` feed items instead.
  6. Return `{ day, countsNow, newlyCounted }`.

  `safeRefreshProgram` never throws and logs the error name only. Call the full recompute from `joinProgram` when the program is live.
- [X] T025 [US2] Call `safeRefreshProgram` next to `safeRefreshLeague` in `safeRefresh` (return `program` alongside `raidKg`/`league`) in services/api/src/lib/squad-stats.ts, in `safeRefreshProtein` in services/api/src/lib/protein-events.ts, and in `safeRefreshSteps` in services/api/src/lib/step-events.ts.
- [X] T026 [US2] Add `program: { day, countsNow, newlyCounted } | null` to `GymSaveResultSchema` in packages/shared/src/contracts/gym.ts and pass it through services/api/src/lib/gym-save.ts.
- [X] T027 [US2] Extend `loadProgramCard` `you.today` (`counts`, `open`, `mealsNeeded`, from today's facts) in services/api/src/lib/program.ts. Extend the pulse `program` live shape (day, `countedDays`, target, `todayCounted`, `open`, `mealsNeeded`) in services/api/src/handlers/squad-pulse-get.ts.
- [X] T028 [P] [US2] Add `todayOpenLine` (e.g. "Log dinner and you're done", "One more meal and a session or your step goal"), `todayCountsLine` ("Day 12 counts"), `welcomeBackLine` ("Welcome back, Day 9 counts" when the previous day didn't count), `progressLine` ("Day 12 of 30 · 9 days counted · 11 to clear") and `settleLine` to apps/web/src/lib/plain.ts.
- [X] T029 [US2] Create apps/web/src/components/program-calendar.tsx: the window's days in program-week rows; counted days filled with the accent data mark; other past days blank (never red); today outlined; days before `joinDate` hidden.
- [X] T030 [US2] Live state in apps/web/src/components/program-card.tsx (progress line, today's open or counts line) and the program page (calendar). Live line in apps/web/src/components/squad-strip.tsx. Gym toast adds `todayCountsLine` when `program.newlyCounted` in apps/web/src/components/gym-screen.tsx.

**Checkpoint**: logging lunch, dinner and a set makes the day count with no program-specific action.

## Phase 5: User Story 3 – Doing it together (P2)

**Goal**: squad card avatars and showed-up marks, feed moments with reactions, profile line.
**Independent test**: quickstart manual steps 3, 6, 7; privacy handler test.

- [X] T031 [P] [US3] Handler test in services/api/test/programs.test.ts checking that:
  - a hidden joined member counts in `joined`/`showedUpToday` but is absent from `members` and never named;
  - the card response for another member contains no `goal`, weight or calorie fields;
  - no feed moment is written for a hidden member.
- [X] T032 [US3] Describe the program feed kinds in services/api/src/handlers/squad-feed-get.ts (reactions via the existing `reactionsView`; owners can't react to their own items); reaction notifications already carry the feed kind (services/api/src/lib/notifications.ts), so add the program kinds to `notificationLine` in apps/web/src/lib/plain.ts.
- [X] T033 [US3] Render the feed cards ("Roshan joined the 30-Day Lean Cut", "Nikhil hit 7 days", "Roshan cleared the 30-Day Lean Cut") in apps/web/src/components/squad-feed.tsx, with copy in apps/web/src/lib/plain.ts.
- [X] T034 [US3] Live card squad row in apps/web/src/components/program-card.tsx: "Day 12 of 30 · 14 in · 9 showed up today", visible avatars in join order with a showed-up mark (`accent` ring); "+N" overflow links to the program page member list.
- [X] T035 [US3] Add `program` (`{ programId, name, countedDays, cleared }` | null, current membership of a visible owner) and `programsCleared` (count of every membership with `clearedAt`, including ones with `leftAt`) to the member profile schema in packages/shared/src/contracts/squad-profile.ts. Fill them in services/api/src/handlers/squad-member-get.ts and render "In the 30-Day Lean Cut · 9 days" and "Program Cleared ×N" on apps/web/src/app/(app)/squad/[memberId]/page.tsx.

## Phase 6: User Story 4 – Weekly summary and gentle hints (P2)

**Goal**: private weekly summaries, goal progress and at most one hint per week.
**Independent test**: domain tests below; quickstart Automated table (hint row).

- [X] T036 [US4] Add failing tests to packages/shared/src/domain/program.test.ts, then implement in packages/shared/src/domain/program.ts:
  - `programWeeks`: days 1–7, 8–14, and so on; partial last week.
  - `weekSummary`: counted within the member's window; weight change from 7-day averages at each week end, each needing ≥ 1 weigh-in; null otherwise.
  - `goalProgress`: baseline = 7-day average up to `joinDate`, else the first weigh-in in the window.
  - `sessionTrend`: per gym session, the top set by e1RM of ticked working sets vs the previous session of the same exercise.
  - `programHint`: `quick_loss` when the weekly change < −1.0 kg; else `recovery` when over 14 days there are ≥ 4 sessions, 0 improved, and ≥ 2 declined; at most one per week.
- [X] T037 [US4] Fill `you.weeks` and `you.goalProgress` in `loadProgramCard` in services/api/src/lib/program.ts, from the caller's own weigh-ins, `SQUADSTATS.lifts[*].improvedDays`, protein days (protein goal only) and gym entries from window start − 28 days. These are computed on read and never stored.
- [X] T038 [P] [US4] Add `weekSummaryLines`, `goalProgressLine` ("−1.4 of 3 kg"), `hintLine` (quick loss: "Down 1.3 kg this week. That's quick; a bit more food may help you keep strength"; recovery: "Lifts have dipped two weeks running. An easier day or more sleep may help") and `weighInNudge` ("Log a weigh-in to see your trend") to apps/web/src/lib/plain.ts.
- [X] T039 [US4] Create apps/web/src/components/program-week.tsx (summary rows, an omitted weight line when null with the single `weighInNudge` link to `/squad/weight`, the hint in a `notice*Class` box) and show the summaries plus goal progress on the program page (own only).

## Phase 7: User Story 5 – Cleared, stickers, badge, share card (P3)

**Goal**: celebrate milestones and the finish; share image with optional weight change.
**Independent test**: quickstart manual step 10.

- [X] T040 [US5] Create apps/web/src/components/program-stickers.tsx (7-day, 14-day and Cleared stickers from `you.milestones`/`clearedAt`, lucide icons, no emoji). Add a one-time Cleared moment (fade only, once per device at `sf:programclear:v1:<programId>`, `prHaptic` best effort) on the program page.
- [X] T041 [US5] Add a `program` template to apps/web/src/lib/share-render.ts (Card styling; name, "N days", "Cleared" / "Finished", optional "−x.x kg" line). Create apps/web/src/components/program-finale.tsx (shown when `you.final`) with a "Show my weight change" switch (off by default) and Share/Download through the existing share flow.
- [X] T042 [P] [US5] Add finale copy (`finaleLine` cleared / finished, e.g. "You showed up 15 days. That's 15 more than zero.", `programsClearedLabel`) to apps/web/src/lib/plain.ts.

## Phase 8: User Story 6 – Coach, foods, suggested targets (P3)

**Goal**: AI coach context, plan staple foods, adopting suggested targets.
**Independent test**: quickstart manual steps 8–9.

- [X] T043 [P] [US6] Add `sf-paneer-bhurji` ("Paneer bhurji", 1 cup), `sf-palak-paneer` ("Palak paneer", 1 cup), `sf-veg-kootu` ("Vegetable kootu / kurma", 1 cup) and `sf-cucumber-salad` ("Cucumber-carrot salad", 1 bowl), with rough macros, to `STANDARD_FOODS`. Rename the `sf-roti` display name to "Roti / chapati / chapathi" in packages/shared/src/domain/foods.ts. Update the count to 44 in packages/shared/test/foods.test.ts.
- [X] T044 [US6] Add `program` to MCP `get_full_context` (own membership only: name, status, day, `lengthDays`, checks, goal, `countedDays`, target, today's open checks, `clearedAt`) in services/api/src/lib/mcp/tools.ts. Assert it in services/api/test/mcp-full-context.test.ts, with no other member's data.
- [X] T045 [US6] Wire `useSuggestedTargets` end to end: the join sheet toggle (T017) → the action → `joinProgram` applying `program.suggestedTargets` through `setTargets` (confirms targets). Covered by one case in services/api/test/programs.test.ts.

## Phase 9: Polish & cross-cutting

- [X] T046 [P] Document feature 027 in CLAUDE.md (routes, items, hooks, privacy, the 496/500 stack budget and the split prerequisite, "never log goals, weights, counted days or names").
- [X] T047 [P] Programs are members-only (constitution VI): verify `apps/web/src/app/_landing` is untouched and no `public` route returns program data.
- [ ] T048 (code review, `pnpm check` and `pnpm synth` = 496 done; manual quickstart walkthrough on dev still to do) Review new code: no `console.*` call includes goals, weights, counted days, names or program text (FR-026), and services/api/src/lib/league.ts gains no program input (FR-025). Then run `pnpm check` and `pnpm synth` (Api stack ≤ 500, expected 496), then walk quickstart.md manual steps 1–10 on dev.

## Dependencies & execution order

- **Setup (T001)** → **Foundational (T002–T006)** → user stories.
- **US1 (T007–T022)** is the MVP and blocks the others (membership, card and routes).
- **US2 (T023–T030)** depends on US1. **US3 (T031–T035)** depends on US2 (counted and today flags). **US4 (T036–T039)** depends on US1 only (own reads) and can run in parallel with US2 and US3 once US1 is done. **US5** depends on US2 (milestones). **US6**: T043 can run at any time; T044 depends on US2; T045 on US1.
- Within a story: domain tests → domain → API lib → handlers/routes → copy → UI.

## Parallel opportunities

- Foundational: T004 and T006 can run alongside T002/T003.
- US1: T014, T015 in parallel after T010–T012; T017/T018 in parallel after T016.
- US2: T028 alongside T024–T027.
- US3: T031 alongside T032–T035.
- US4 (T036–T039) in parallel with US3.
- US6 T043 at any time.

## Implementation strategy

1. **MVP = US1 + US2**: publish → join → days count from existing logs. This already delivers the Lean Cut for Nikhil and Roshan.
2. Add US3 (social) and US4 (summaries and hints), then US5 (celebration) and US6 (coach, foods, targets).
3. Rollout: deploy (no backfill needed; programs start fresh). An admin creates and publishes the Lean Cut from Settings → Admin → Programs.
