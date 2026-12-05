# Tasks: Weekly Squad League

**Input**: Design documents from `/specs/026-weekly-squad-league/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/api.md, quickstart.md

**Tests**: lean-test rule (constitution III): failing tests first for the new pure domain module and one access test; no UI/copy/schema tests.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [ ] T001 Amend constitution principle VI with "A weekly points league may rank members; points never come from absolute weight lifted, volume or bodyweight." and bump to 2.10.0 (Sync Impact Report, Last Amended 2026-12-05) in .specify/memory/constitution.md

## Phase 2: Foundational (blocking)

- [ ] T002 Write failing tests for `scoreWeek` (5 worked examples from spec: caps 3/day 6/week PRs, 2 extra days, target on the day reached, streak bonus only with a workout day and `streakAtStart ≥ 14`), `rankLeague` (ties share rank, earlier `reachedAt` first, 0 points → notStarted, movement from `dayStart`), `rivalPath` (12-point gap Saturday → workout + PR; out of reach → null; respects caps and days left), `titleRace` (hidden when < 2 qualify) in packages/shared/src/domain/league.test.ts
- [ ] T003 Implement packages/shared/src/domain/league.ts: `POINTS`, `PR_DAY_CAP=3`, `PR_WEEK_CAP=6`, `EXTRA_DAY_CAP=2`, `STREAK_BONUS_MIN=14`, `LEAGUE_STEPS=8000`, `MIN_PR_SESSIONS=3`, types `WeekFacts`/`PointEvent`/`PointType`/`TitleId`, `scoreWeek`, `breakdownOf`, `weekFactsFor` (from entries, stats.prDays with `sessionsBefore ≥ 3`, steps, protein), `streakAtWeekStart`, `leagueWeekBounds` (squad tz: start, end, endsAt), `rankLeague`, `rivalPath`, `titleRace`/`TITLE_IDS`; export from packages/shared/src/index.ts
- [ ] T004 Add `sessionsBefore` to `PrDay` (count of earlier dates with a working set) in `walkLift`/`prDayOf` in packages/shared/src/domain/squad.ts
- [ ] T005 [P] Create strict schemas `LeagueResponseSchema`, `LeagueWeekResponseSchema`, `LeagueHistorySchema`, `LeagueBadgesSchema`, `PulseLeagueSchema`, `TitleIdSchema`, `PointTypeSchema` in packages/shared/src/contracts/league.ts (people only via `SquadMemberSchema`; per contracts/api.md) and export them
- [ ] T006 Create `LeagueRepo` (`getWeek`, `putWeek` with `gsi1pk = LEAGUE#global#<ws>`, `listWeek(ws)` via gsi1, `getFrozen`, `putFrozenIfAbsent`, `listFrozen`, `getTitles`, `putTitlesIfAbsent`) in services/api/src/lib/league-repo.ts; add `league` to `Deps` in services/api/src/lib/deps.ts and an in-memory fake in services/api/test/fakes.ts
- [ ] T007 Implement `refreshLeague(userId, deps)` (weeks touching today−2…today; `closed` set once after close; `dayStart` per squad date; `reachedAt` on change; returns `{ added, rank, rankChanged }` for the current week) and `safeRefreshLeague` (never throws, logs error name only) in services/api/src/lib/league.ts
- [ ] T008 Call league refresh from `safeRefresh` (return `league` alongside `raidKg`) in services/api/src/lib/squad-stats.ts, from `safeRefreshProtein` in services/api/src/lib/protein-events.ts and `safeRefreshSteps` in services/api/src/lib/step-events.ts (widen their deps types)

## Phase 3: User Story 1 – See who's winning this week (P1) 🎯 MVP

**Independent test**: quickstart scenarios 1–5 (board rows, gaps, not started, breakdown).

- [ ] T009 [US1] Implement `loadLeague(viewerId, deps)` (one gsi query for the live week, profiles, visibility filter, `rankLeague`, breakdowns, `you` gap, rival, last podium) in services/api/src/lib/league.ts
- [ ] T010 [US1] Create handler `squad-league-get.ts` (live mode; viewer prompts moved from boards) in services/api/src/handlers/squad-league-get.ts; delete services/api/src/handlers/squad-boards-get.ts and `buildSquadBoards`/`SquadBoardsSchema` (keep Hall of Fame pieces) in packages/shared/src/domain/boards.ts and packages/shared/src/contracts/squad-boards.ts
- [ ] T011 [US1] Swap route `/squad/boards` → `route("squad-league-get", HttpMethod.GET, "/squad/league", { avatars: "read", write: true })` in infra/lib/api-stack.ts (update infra stack test if it names the route)
- [ ] T012 [P] [US1] Handler test: a hidden member is absent from another member's rows/notStarted but sees their own `you` points in services/api/test/squad-league-get.test.ts
- [ ] T013 [P] [US1] Add `LEAGUE_COPY` and formatters (`leagueWeekLabel`, `endsInLabel`, `gapLine`, `breakdownLine`, `movementLabel`, `titleName`) in apps/web/src/lib/plain.ts
- [ ] T014 [US1] Create client `LeagueBoard` (rows, movement, highlighted own row with gap, "Not started this week" group, tap → breakdown `BottomSheet`, last podium on Monday) in apps/web/src/components/league-board.tsx
- [ ] T015 [US1] Rebuild /squad: fetch `/squad/league`; order League board, Rival card, Raid, Feed, Title race + "Records" link; remove BoardCard/BodyweightSquadCard/SegmentLinks in apps/web/src/app/(app)/squad/page.tsx; delete apps/web/src/app/(app)/squad/boards/, apps/web/src/components/board-card.tsx, apps/web/src/components/board-list.tsx; move Hall of Fame to apps/web/src/app/(app)/squad/records/page.tsx

## Phase 4: User Story 2 – Weekly close, crown, history (P1)

**Independent test**: quickstart scenario 6.

- [ ] T016 [US2] Implement `ensureWeekFrozen(deps)` (rank `closed ?? current` of visible members, `putFrozenIfAbsent`, champion feed item `lgchamp#<ws>`) and closed-week / history loaders in services/api/src/lib/league.ts; serve `?week=` and `?history=1` in services/api/src/handlers/squad-league-get.ts
- [ ] T017 [US2] `GET /me` returns `league: { championId, titles }` (visible members only; calls `ensureWeekFrozen`) in services/api/src/handlers/me-get.ts and packages/shared/src/contracts/me.ts
- [ ] T018 [US2] `GET /squad/members/{id}` returns `crowns` and `titles` in services/api/src/handlers/squad-member-get.ts and packages/shared/src/contracts/squad-profile.ts
- [ ] T019 [P] [US2] `LeagueBadgesProvider` context + `Avatar` optional `userId` drawing a lucide `Crown` for the champion in apps/web/src/components/league-badges.tsx and apps/web/src/components/avatar.tsx; wrap the shell in apps/web/src/app/(app)/layout.tsx; pass `userId` at league, feed, strip, profile, today and header call sites
- [ ] T020 [US2] Countdown header (minutes from Sunday 18:00) in apps/web/src/components/league-board.tsx; past weeks page (list + a closed week) in apps/web/src/app/(app)/squad/league/page.tsx; crowns "×N" and title chips (first 2 + "+N") in apps/web/src/components/member-profile.tsx

## Phase 5: User Story 3 – Workouts snippet and toast (P2)

**Independent test**: quickstart scenario 9.

- [ ] T021 [US3] Pulse gains `league` (rank, points, gapToAbove, aboveName, leadOver) in services/api/src/handlers/squad-pulse-get.ts and packages/shared/src/contracts/squad-pulse.ts
- [ ] T022 [US3] `GymSaveResult.league` from `saveGymEntry` in services/api/src/lib/gym-save.ts and packages/shared/src/contracts/gym.ts
- [ ] T023 [US3] Strip line "#R this week · N behind X" / "Log today to join the league" → /squad#league in apps/web/src/components/squad-strip.tsx; toast "+N pts · you're #R" in apps/web/src/components/gym-screen.tsx

## Phase 6: User Story 4 – Rival card (P2)

**Independent test**: quickstart scenario 5.

- [ ] T024 [US4] `RivalCard` ("Catch X · N pts" + path line, lead mode, out of reach, join prompt; hidden when `rival` null and no join prompt) in apps/web/src/components/rival-card.tsx

## Phase 7: User Story 5 – Session feed cards and league events (P3)

**Independent test**: quickstart scenario 8.

- [ ] T025 [US5] Repo: `listDay(userId, squadId, date, nowIso)` (upsert listed `day#` item without `postedAt`), `unpostDay` keeps `gsi1pk` in services/api/src/lib/squad-repo.ts
- [ ] T026 [US5] `refreshSquadStats`: stop creating `pr#` items (keep existing until migrated), list `day#` items for workout days in today−2…today (non-seed), keep `lgpass#`/`lgchamp#`/`title#` prefixes in services/api/src/lib/squad-stats.ts and packages/shared/src/domain/squad.ts
- [ ] T027 [US5] "Passed" event in `refreshLeague` (current week, visible members, `lgpass#<squadDate>` at most one per day) in services/api/src/lib/league.ts
- [ ] T028 [US5] Feed read: list every `workout_day`, skip `pr`, add `league_pass`/`league_champion`/`title` with `league`/`title` fields (drop when either member hidden) in services/api/src/handlers/squad-feed-get.ts and packages/shared/src/contracts/squad.ts; `SquadEventKind` additions in packages/shared/src/domain/squad.ts
- [ ] T029 [US5] Render session cards (label · N exercises · N PRs, expandable PR list) and league/title cards in apps/web/src/components/squad-feed.tsx; feed wording in apps/web/src/lib/plain.ts
- [ ] T030 [US5] `pnpm admin squad migrate-sessions` (reactions `pr#` → `day#`, delete PR items, re-runnable) in infra/scripts/admin.ts

## Phase 8: User Story 6 – Monthly titles (P3)

**Independent test**: quickstart scenario 7.

- [ ] T031 [US6] Title race in `loadLeague` (week items of the month via gsi, stats for Iron Streak/Biggest Leap, frozen weeks for League Champ) and `ensureTitlesAwarded` (`TITLES#<prevMonth>` + `title#` feed items) in services/api/src/lib/league.ts
- [ ] T032 [US6] `TitleRace` component (title · leader value · runner-up value) in apps/web/src/components/title-race.tsx; title chips on league rows in apps/web/src/components/league-board.tsx

## Phase 9: User Story 7 – Page order, bodyweight moved (P3)

**Independent test**: quickstart scenario 10.

- [ ] T033 [US7] Own profile renders `BodyweightCard` (fetch `/me/weight?range=M` only when `isYou`) in apps/web/src/app/(app)/squad/[memberId]/page.tsx; delete apps/web/src/components/bodyweight-squad-card.tsx if unused
- [ ] T034 [US7] `/squad/weight`: Me | Squad segment only when the viewer shares their trend in apps/web/src/app/(app)/squad/weight/page.tsx

## Phase 10: Polish

- [ ] T035 `pnpm admin squad league-backfill` (current week for every member) in infra/scripts/admin.ts
- [ ] T036 Update CLAUDE.md with a "Weekly squad league (feature 026)" section and mark feature 010/013 board notes as replaced
- [ ] T037 Run `pnpm check` and `pnpm synth`; fix failures

## Dependencies

- Phase 2 blocks all stories. US1 → US2 (board UI), US3, US4 (league data). US5 and US6 depend on Phase 2 + T009. US7 is independent after Phase 1.
- Within US1: T009 → T010 → T011; T013 → T014 → T015.

## Parallel examples

- Phase 2: T004, T005 in parallel after T002/T003 start.
- US1: T012 and T013 in parallel with T014.
- US2: T019 in parallel with T016–T018.

## Implementation strategy

MVP = Phase 1–3 (league board with live points). Then US2 (freeze, crown), US3/US4, US5 feed, US6 titles, US7 cleanup, polish.
