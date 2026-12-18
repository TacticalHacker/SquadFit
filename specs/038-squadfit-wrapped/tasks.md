# Tasks: SquadFit Wrapped 2026 (Ghost race + Roast mode)

**Input**: Design documents from `/specs/038-squadfit-wrapped/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/api.md, quickstart.md

**Tests**: lean-test rule (constitution III). Failing tests come first for the new pure domain module (`wrapped.test.ts`: window, period, race, captions, your race, lanes, share dots, every roast's boundary). There is one handler test file for the access and privacy rules (`squad-wrapped-get.test.ts`), plus one case each in `squad-pulse.test.ts` and `infra/test/stacks.test.ts`. No UI, copy or schema tests.

**Dates**: build by 27 Dec, deploy 28 Dec, opens by itself on 30 Dec at 00:00 squad time (plan "Build order").

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[USn]**: the user story in spec.md

## Phase 1: Setup

- [X] T001 [P] Add `"NOT_OPEN"` (404, outside the Wrapped window) to `ApiErrorCodeSchema` in packages/shared/src/contracts/errors.ts.
- [X] T002 [P] Add a `.theme-dark` rule to apps/web/src/app/globals.css, right after the `@media (prefers-color-scheme: dark) { :root { … } }` block (research R8):
  - It holds the same custom properties with the same dark values, plus `color-scheme: dark`.
  - Add the comment "Keep in sync with the dark media query above (and DARK in lib/share-render.ts)".
  - Change no existing token.
- [X] T003 [P] Create apps/web/src/app/wrapped/fonts.ts with `export const plexDisplay = IBM_Plex_Sans({ weight: "700", subsets: ["latin"], variable: "--font-plex-sans-display" })` from `next/font/google`, declared the way `plexSans` is in apps/web/src/app/layout.tsx. Leave layout.tsx at 400/500/600, so no other page preloads 700 (research R9).

## Phase 2: Foundational (blocking)

- [X] T004 [P] Create strict zod schemas in packages/shared/src/contracts/wrapped.ts, exactly per contracts/api.md, and export the module from packages/shared/src/index.ts:
  - `WrappedWeekSchema` `{ start, end }` (`DateSchema`).
  - `WrappedRunnerSchema`:
    - fields `userId`, `displayName`, `avatarUrl` (string | null), `isYou`, `weekly` (array of ints 0–7), `place` (int ≥ 1), `total` (int ≥ 0);
    - strict, so a timezone, username, calories, body weight, kg or volume can't pass (FR-051).
  - `WrappedRoastSchema`: a discriminated union on `id`. Every member is strict and every int is non-negative.
    - `leg-day { legDays, chestBackDays, weeks }`
    - `missing-weekday { weekday 0–6 (0 = Monday), top: [{ weekday, days }, { weekday, days }] }` (a 2-tuple)
    - `unticked { sets, days }`
    - `one-love { name, days, gymDays, next: { name, days } | null }`
    - `night-owl { time "HH:MM", 24 h }`
    - `ghost-week { weekStart }`
  - `WrappedResponseSchema`: `year: z.literal(2026)`, `preview`, `period { start, end, weeks }`, `race: { runners (min 2), leadChanges } | null`, `you { inRace, hidden, total, place: int | null }`, `roasts` (max 3).
  - Export the types `WrappedResponse`, `WrappedRunner`, `WrappedRoast`, `WrappedWeek`.
- [X] T005 [P] Add `wrappedOpen: z.boolean().default(false)` to `SquadPulseSchema` in packages/shared/src/contracts/squad-pulse.ts, so an older API parses as closed (research R4). If the `body` in services/api/src/handlers/squad-pulse-get.ts is typed as `SquadPulse`, set `wrappedOpen: false` there until T026.
- [X] T006 [P] Write failing tests in packages/shared/src/domain/wrapped.test.ts:
  - `isWrappedOpen`:
    - squad dates 29 Dec 2026 closed, 30 Dec open, 31 Jan 2027 open, 1 Feb closed;
    - with `opensOn = "2026-12-18"`: 18 Dec open, 17 Dec closed, 1 Feb still closed (the close date never moves).
  - `wrappedPeriod`:
    - visible first workouts 18 Nov and 2 Dec, with a caller fallback of 9 Nov: start Mon 16 Nov 2026, end Sun 27 Dec, 6 Mon–Sun weeks. The fallback is ignored when visible dates exist.
    - no visible dates and the caller's 2 Dec: start Mon 30 Nov.
    - no dates at all: `weeks: []`.
    - a first date before 2025-12-29: clamped to 2025-12-29.
    - visible first dates only after 27 Dec: `weeks: []`.
- [X] T007 Implement packages/shared/src/domain/wrapped.ts and export it from packages/shared/src/index.ts:
  - Constants: `WRAPPED_2026 = { year: 2026, periodEnd: "2026-12-27", earliestStart: "2025-12-29", opensOn: "2026-12-30", closesOn: "2027-01-31" }`, `LANES_MAX = 8`, `ROASTS_MAX = 3`.
  - `isWrappedOpen(squadToday, opensOn = WRAPPED_2026.opensOn)` = `opensOn <= squadToday && squadToday <= WRAPPED_2026.closesOn`, compared as `YYYY-MM-DD` strings.
  - `wrappedPeriod(visibleFirstDates, callerFirstDate)` → `{ start, end, weeks: { start, end }[] }`:
    - follows data-model "WrappedPeriod", using `weekStart` (domain/week.ts) and `addDays` (domain/day.ts);
    - an empty period has `weeks: []` and `start = end = WRAPPED_2026.periodEnd`.
- [X] T008 Create services/api/src/handlers/squad-wrapped-get.ts, exporting `handle(event, deps)` like squad-pulse-get.ts:
  1. Get the caller with `getCaller(event)` and their profile. Return 409 `PROFILE_REQUIRED` when there is none, as squad-pulse-get.ts does.
  2. Read `settings = await deps.squad.getSquadSettings(SQUAD_ID)` and set `squadToday = localDate(deps.now(), settings.timezone)`.
  3. Preview and the window (research R3):
     - `previewAsked = event.queryStringParameters?.preview === "1" && caller.isAdmin`.
     - When `!isWrappedOpen(squadToday) && !previewAsked`, return `apiError(404, "NOT_OPEN", …)`. A member sending `preview=1` gets this same 404, not a 403.
     - The body's `preview` is true only when served outside the window.
  4. Load runners:
     - call `deps.profiles.listCommunity()`;
     - visible means `leaderboardVisible !== false`. Never use `visibleTo`, which lets a hidden caller in (research R2);
     - make one `deps.squad.batchGetStats` call for the visible ids plus the caller.
  5. Set `period = wrappedPeriod(<visible members' firstWorkoutDate>, <caller's firstWorkoutDate>)`.
  6. Build the rest of the body; US1 and US2 fill in `race` and `roasts`:
     - `you.inRace: false`;
     - `you.hidden: profile.leaderboardVisible === false`;
     - `you.total`: the caller's `SQUADSTATS.weeks[<Monday>].days` summed over the period weeks;
     - `you.place: null`;
     - `race: null`;
     - `roasts: []`.
  7. Return `ok(WrappedResponseSchema.parse(body))`. No `console.*` with names, days, roasts or entries (FR-052).
- [X] T009 Wire the route:
  - In services/api/src/handlers/squad-raids.ts, add `case "GET /squad/wrapped":` with a "feature 038" comment, importing `handle as wrapped` from ./squad-wrapped-get.
  - In infra/lib/api-stack.ts, add `squadRaids.also(HttpMethod.GET, "/squad/wrapped");` after the existing `.also` calls. This is +1 resource (399/500) and no new permission (research R14).
  - In infra/test/stacks.test.ts:
    - add `"GET /squad/wrapped"` to the list in "exposes the expected routes";
    - change the budget test's title from 398 to 399.
- [X] T010 Write services/api/test/squad-wrapped-get.test.ts with the in-memory fakes:
  - Helpers from ./fakes: `makeDeps`, `makeEvent`, `seedProfile`, `parse`, and `setNow` for the clock. Build the admin event with `makeEvent({ groups: "[admin]" })`. Pass `preview=1` as a query string the way `makeEvent` supports it (check its options).
  - Clock on 29 Dec 2026, squad timezone:
    - a member gets 404 `NOT_OPEN`;
    - an admin with `preview=1` gets 200 with `preview: true`;
    - a member with `preview=1` gets 404 `NOT_OPEN`.
  - Clock on 30 Dec: a member gets 200 with `preview: false`.
  - No profile: 409 `PROFILE_REQUIRED`.
- [X] T011 [P] Add the Wrapped base copy to apps/web/src/lib/plain.ts:
  - `WRAPPED_COPY`:
    - the close label and the next/back screen-reader labels;
    - the progress label;
    - the error title and "Try again";
    - the cover lines "Your squad's 2026, replayed." and "Inside: Ghost race · Roast mode (if you dare)".
  - `wrappedWeeksLine(weeks, start)` → "N weeks of SquadFit, Nov 16 to Dec 27." (FR-031).
- [X] T012 [P] Create apps/web/src/lib/wrapped-flags.ts with `useSyncExternalStore` stores over `localStorage` (research R10, data-model "On-phone keys"):
  - Follow the `sf:squadstrip:v1` store in apps/web/src/components/squad-strip.tsx: same-tab listeners plus the `storage` event, and try/catch around storage.
  - `useWrappedSeen(username, serverSnapshot: boolean)` and `markWrappedSeen(username)` for `sf:wrapped:seen:v1:<username>` = `1`. The server snapshot is a parameter: `WrappedCard` passes `true` (the replay row) and `SquadStrip` passes `false` (unseen).
  - `useRoastChoice(username)` → `"on" | "off" | null` (server snapshot `null`), and `setRoastChoice(username, "on" | "off")`, for `sf:wrapped:roast:v1:<username>`.
- [X] T013 Create apps/web/src/app/wrapped/page.tsx, a segment outside `(app)` like apps/web/src/app/setup/page.tsx (research R7):
  - Export `viewport: Viewport = { themeColor: "#141310" }`, the dark `--bg`. See node_modules/next/dist/docs/01-app/03-api-reference/04-functions/generate-viewport.md.
  - The root is `<main className={`${plexDisplay.variable} theme-dark fixed inset-0 overflow-hidden bg-paper text-ink`}>`, with `<Suspense fallback={<BrandLoader />}>` around an async child.
  - The child does every dynamic read inside the Suspense boundary (Cache Components):
    - it awaits `searchParams`, copying how apps/web/src/app/(app)/workouts/gym/page.tsx reads `?date=`;
    - it awaits `requireProfile()` for `username`;
    - it calls `apiFetch(preview ? "/squad/wrapped?preview=1" : "/squad/wrapped", { schema: WrappedResponseSchema })`.
  - An `ApiRequestError` with status 404 and code `NOT_OPEN` calls `notFound()`; other errors are rethrown to error.tsx.
  - Render `<WrappedStory data={data} username={username} />`.
  - No proxy change: `/wrapped` isn't in `PUBLIC_PATHS`, so it is already members-only.
- [X] T014 [P] Create apps/web/src/app/wrapped/error.tsx as a client component taking `{ error, retry }`, like apps/web/src/app/(app)/error.tsx:
  - It has its own `theme-dark fixed inset-0 bg-paper text-ink` wrapper, because the page's root isn't rendered when the page fails.
  - Text from `ERROR_COPY` / `WRAPPED_COPY`, a **Try again** button that calls `retry()`, and an ✕ `<Link href="/squad">`.
- [X] T015 [P] Create apps/web/src/components/wrapped/cover-card.tsx (FR-031, FR-032):
  - the `Logo` from apps/web/src/components/brand.tsx;
  - "Your squad's 2026, replayed." in Plex 700 at 64–112 px (`font-[family-name:var(--font-plex-sans-display)] font-bold`);
  - `wrappedWeeksLine(period.weeks.length, period.start)`, left out when `weeks` is empty;
  - "Inside: Ghost race · Roast mode (if you dare)".
- [X] T016 Create apps/web/src/components/wrapped/wrapped-story.tsx, the client story player (FR-030, FR-033, research R12):
  - Props `{ data: WrappedResponse; username: string }`. It builds an ordered card list and keeps the current index. For now the list is only the Cover; the stories add their cards.
  - Progress segments at the top, one per card: done, current, to come.
  - Tap zones are two transparent `<button>`s filling the card area, under the card content: the left 1/3 goes back, the right 2/3 goes next. The card layer is `pointer-events-none`, with `pointer-events-auto` on its own controls, so taps on pause, the scrubber, chips and buttons never change cards.
  - ← and → move between cards, and Escape goes to `/squad`. ✕ is a 44 px `<Link href="/squad">` with an `aria-label` from `WRAPPED_COPY`.
  - No auto-advance.
  - Layout: full `100dvh` with safe-area padding; primary buttons in the bottom third; no scale animations.

**Checkpoint**: `pnpm check` passes. With the clock inside the window, or with `?preview=1` as an admin, `/wrapped` shows the dark full-screen player with the cover. Outside the window, a member gets the 404 page.

## Phase 3: User Story 1 – Watch the Ghost race (P1) 🎯 MVP

**Goal**: the race plays week by week with crowns and captions. Then "Your race" shows the place, gap, place per week, leaders and the comeback.
**Independent test**: the race rows in quickstart "Automated checks", and manual steps 2–3 (`?preview=1` as an admin on dev).

- [X] T017 [US1] Add failing tests to packages/shared/src/domain/wrapped.test.ts:
  - `buildRace`, with weekly `[3,4,5,3,2,4]` vs `[4,4,4,4,4,4]`:
    - running totals for each week;
    - competition places (1, 1, 3), with ties sharing a place;
    - `leaders` = everyone tied at the max, and none while the max is 0;
    - the final `place`/`total`;
    - display order by place, then name.
  - Lead changes:
    - leader A alone in weeks 1–2, then B alone from week 3: one lead change, in week 3;
    - a single leader in week 1 is never a lead change;
    - a change to a shared lead is not a lead change.
  - `raceCaptions`, one case per FR-015 rule in priority order:
    - week 1: a single leader (`start`) and a tie (`startTie`);
    - final week:
      - the viewer 2nd and 3 behind: `final` with `you: { place: 2, behind: 3 }`;
      - the viewer wins: `finalYou` with `ahead` and `second`;
      - a tie for the win: `finalTie`;
      - the viewer isn't a runner: `you: null`;
    - `leadChange` with `neverBack: true` when B is the sole leader in every later week, `false` otherwise;
    - `holds` with 2–3 runners tied for second (`tiedBehind`), and with 4+ (`pack: true`);
    - `bestWeek` only when the most days in that week is ≥ 5 (4 falls through);
    - `shared` otherwise.
  - `yourRace`:
    - place, of and total;
    - gap: `behind` (one name, two names, 3+ → `others`), `wonBy` and `tiedWin`;
    - `placeByWeek` and `leadersByWeek`;
    - `comeback`: last in week 1, then tied 3rd of 5, shows it (a climb ≥ 2); a climb of 1 gives `null`; equal climbs go to the better final place, then the name.
  - `raceLanes`:
    - 10 runners with the viewer 9th: the top 7 plus the viewer (`viewerPlace: 9`);
    - a viewer in the top 8: the top 8;
    - the viewer's lane comes first (FR-014);
    - `scaleMax` = the true largest final total.
- [X] T018 [US1] Implement `buildRace`, `raceCaptions`, `yourRace` and `raceLanes` in packages/shared/src/domain/wrapped.ts, with the shapes in data-model.md ("RaceWeek", "Caption", "YourRace", "Lanes"):
  - Use `rankRows` (domain/squad.ts) for competition rank, or the same 1, 1, 3 rule if its shape doesn't fit.
  - Captions carry ids, never names; the wording lives in plain.ts.
- [X] T019 [US1] Fill in the race in services/api/src/handlers/squad-wrapped-get.ts (FR-010, FR-011):
  - For each visible member with stats: `weekly = period.weeks.map((w) => stats.weeks[w.start]?.days ?? 0)`. A member is a runner when their total is ≥ 1.
  - `buildRace(runners, caller.userId)` gives each runner's `place`/`total` and the `leadChanges`.
  - `race = runners.length >= 2 ? { runners: <ordered by place, then name>, leadChanges } : null`.
  - A runner is `{ userId, displayName, avatarUrl, isYou, weekly, place, total }` and nothing else. `avatarUrl` comes from the avatar helper the squad handlers use (`avatarUrl(profile, deps.avatars)`).
  - `you.inRace` and `you.place` come from the caller's own runner row. A hidden caller never has one.
- [X] T020 [US1] Add cases to services/api/test/squad-wrapped-get.test.ts, seeding `SQUADSTATS` the way squad-pulse.test.ts does:
  - a hidden caller with workouts: `you.hidden: true`, `you.place: null`, not in `race.runners`, and `you.total` = their days;
  - a hidden member with the earliest first workout doesn't move `period.start` and isn't a runner;
  - another runner's object has exactly `userId, displayName, avatarUrl, isYou, weekly, place, total`;
  - a single visible runner gives `race: null`.
- [X] T021 [P] [US1] Add the race wording to apps/web/src/lib/plain.ts:
  - `ordinal(n)`: "1st", "2nd", "3rd", "4th", "11th"–"13th", "21st", "22nd", "23rd". There is no such helper yet.
  - `raceCaptionLine(caption, nameOf, viewerId)` for every caption kind in FR-015. The viewer is "You", with matching verb forms: "You take the lead in week 4.", "You hold on.", "You win with 24 days, 3 ahead of Swathi."
  - `weekChipLine(index, week)` → "Week 4 · Dec 7–13", and the titles "Ghost race" / "Ghost race · Final".
  - `placeLine(place, of, tied)` → "2nd of 5" or "tied 3rd".
  - `gapLine(gap, nameOf)` → "3 days behind Swathi" (two names at most, else "N others"), "You won by D", or "Tied for the win".
  - The text for:
    - the comeback;
    - "Who led each week";
    - the hidden notice: "You're hidden from the squad board, so you're not in the race. You trained N days.";
    - the 0-day card: "Your Wrapped starts with your first workout";
    - the fewer-than-2-runners line.
- [X] T022 [US1] Create apps/web/src/components/wrapped/race-card.tsx (FR-013, FR-014, FR-032, FR-034, research R11):
  - Frames come from `buildRace` on the server's `weekly`. It is the same function, so the final places and totals equal the server's. Lanes come from `raceLanes` (8 at most).
  - Each lane:
    - a track with `container-type: inline-size`, gridlines every 5 days and a finish line at `scaleMax`;
    - the avatar is `Avatar` without `userId`, so no league crown shows;
    - it moves with `transform: translateX(calc(<fraction> * (100cqw - <avatar size>)))` and `transition: transform 1200ms`, then holds for 1.3 s (a setTimeout chain);
    - a dashed ring marks last week's position, except on the final frame.
  - Colours:
    - "You" in turmeric (`text-accent` / `border-accent`);
    - other runners neutral grey;
    - a turmeric lucide `Crown` on every leader;
    - no gradients or glows.
  - The week chip; the title "Ghost race", which becomes "Ghost race · Final"; the caption in an `aria-live="polite"` region; an sr-only list of the final standings.
  - Controls:
    - pause/play;
    - a week scrubber (`<input type="range">` with a 44 px hit area);
    - a replay button once the race finishes.
  - With reduced motion, `motion-reduce:transition-none` shows still frames at the same pace. The card never advances to the next card by itself.
- [X] T023 [US1] Create apps/web/src/components/wrapped/your-race-card.tsx (FR-016):
  - the place of N in Plex 700 and turmeric, the total workout days and the gap line;
  - an SVG line chart of `placeByWeek`, with 1st at the top and one point per week (hand-written SVG, like weight-chart.tsx);
  - "Who led each week": one avatar per week, several small ones when tied, drawn with `Avatar` without `userId`;
  - "Comeback of the race", when `comeback` isn't null;
  - variants:
    - a hidden caller: the notice and their total;
    - 0 days: "starts with your first workout";
    - fewer than 2 runners: their own total and weeks only.
- [X] T024 [US1] In apps/web/src/components/wrapped/wrapped-story.tsx, set the card list to: Cover → Ghost race (only when `race` isn't null) → Your race (or its hidden, 0-day or own-totals variant).

## Phase 4: User Story 4 – Find it (P1)

**Goal**: from 30 Dec to 31 Jan, the `/squad` card and the Workouts strip line lead to `/wrapped`. The card folds to a replay row after one view. Dev can be opened early for testing.
**Independent test**: the handler and pulse tests with the clock on 29 Dec, 30 Dec and 1 Feb, and with the dev override; quickstart "Go-live check" (a) on dev.

- [X] T025 [US4] Add the API side of the dev-only open-date override (research R3):
  - In services/api/src/lib/deps.ts:
    - add `wrappedOpensOn?: string` to `Deps`;
    - in `getDeps()`, read `process.env.WRAPPED_OPENS_ON` and keep it only when `DateSchema.safeParse` succeeds; otherwise leave it `undefined`.
    - Never use `requireEnv` for it: every other function lacks the variable and would throw at cold start.
    - The fakes leave it unset.
  - In services/api/src/handlers/squad-wrapped-get.ts, pass `deps.wrappedOpensOn` to `isWrappedOpen`.
- [X] T026 [US4] In services/api/src/handlers/squad-pulse-get.ts, set `wrappedOpen: isWrappedOpen(localDate(now, settings.timezone), deps.wrappedOpensOn)`. The handler already reads `settings`. The flag ignores preview (contracts/api.md).
- [X] T027 [US4] Add the infra side of the dev-only override:
  - In infra/lib/config.ts, add `wrappedOpensOn?: string` to `StageConfig`. Set it to `"2026-12-18"` for dev only, with the comment "Dev only: opens Wrapped early for device tests (feature 038). Never set for prod."
  - In infra/lib/api-stack.ts, add `if (config.wrappedOpensOn) squadRaids.fn.addEnvironment("WRAPPED_OPENS_ON", config.wrappedOpensOn);`. This follows the `USER_POOL_ID` pattern and adds no resource.
- [X] T028 [US4] Add the tests:
  - services/api/test/squad-pulse.test.ts, one case: `wrappedOpen` is false on 29 Dec and true on 30 Dec with no override, and true on 18 Dec with `ctx.deps.wrappedOpensOn = "2026-12-18"`.
  - services/api/test/squad-wrapped-get.test.ts: with the clock on 18 Dec and `deps.wrappedOpensOn = "2026-12-18"`, a member gets 200 with `preview: false`.
  - infra/test/stacks.test.ts:
    - `getStageConfig("prod").wrappedOpensOn` is undefined;
    - in the dev template, exactly one function has `WRAPPED_OPENS_ON` in its environment, and it is the `squad-raids` one.
- [X] T029 [P] [US4] Add to `WRAPPED_COPY` in apps/web/src/lib/plain.ts:
  - "Your 2026 Wrapped is here", used as the card title and as the strip line;
  - the card's sub line and button text;
  - "Replay your 2026 Wrapped".
- [X] T030 [US4] Create apps/web/src/components/wrapped/wrapped-card.tsx, a client component with props `{ username }` (research R10):
  - It reads `useWrappedSeen(username, true)`. Its server snapshot is the replay row.
  - Unseen: the full card, using `cardClass`, the title, the sub line and a primary `buttonClass` "Open" link.
  - Seen: a one-line "Replay your 2026 Wrapped" row (`min-h-11`, with a chevron).
  - Both versions are a `<Link href="/wrapped">`.
- [X] T031 [US4] In apps/web/src/app/(app)/squad/page.tsx, take `username` from `requireProfile()` and render `<WrappedCard username={username} />` first on the page while `pulse?.wrappedOpen` (FR-004). The page already fetches the pulse.
- [X] T032 [US4] Add the Wrapped line to apps/web/src/components/squad-strip.tsx (FR-005, research R10):
  - Add a `username` prop. Set `const seen = useWrappedSeen(username, false)` and `wrappedLine = pulse.wrappedOpen && !seen`. The strip's polled pulse keeps it up to date.
  - While `wrappedLine`, the summary row, folded or open, is split in two:
    - a `Link href="/wrapped"` holding the faces and the text "Your 2026 Wrapped is here";
    - a separate 44 px chevron `<button>` with `aria-expanded`/`aria-controls` that still folds and unfolds the strip.

    A `<button>` can't contain a link, which is why the row splits. Both parts stay inside the same `min-h-11` row, so the height never changes under the gym list.
  - The early return `if (!showMembers && !pulse.raid && !pulse.you.askTrainingNow && !pulse.program) return null;` gains `&& !wrappedLine`.
- [X] T033 [US4] Pass `username` to `SquadStrip`:
  - apps/web/src/app/(app)/workouts/gym/page.tsx already has it;
  - apps/web/src/app/(app)/workouts/page.tsx must destructure it from `requireProfile()`, which today takes only `{ profile }`.
- [X] T034 [US4] In apps/web/src/components/wrapped/wrapped-story.tsx, call `markWrappedSeen(username)` once on mount, except when `data.preview`. An admin's preview before 30 Dec doesn't count, so their phone still shows the full card on launch day (research R10).

## Phase 5: User Story 2 – Roast mode (P2)

**Goal**: after "Your race", an opt-in card leads to up to 3 roast cards about the member's own habits. The choice is kept on the phone, and "off" sticks.
**Independent test**: the roast rows in quickstart.
- Seed a member with 4 leg days and 19 chest/back days, no Sundays and 17 unticked sets.
- Tap **Roast me**: three cards show those numbers.
- Tap **Turn off roasts**, then reopen Wrapped: no opt-in card and no roast cards.

The **Turn roasts on** link (US2 AS6) lands with the share card, in T048.

- [X] T035 [US2] Add failing tests to packages/shared/src/domain/wrapped.test.ts for `roastFacts` + `pickRoasts` (FR-021, quickstart table):
  - leg-day:
    - 4 leg days vs 19 chest/back days fires;
    - 6 vs 18 fires (exactly ⅓);
    - 4 vs 5 doesn't fire (chest/back days < 6);
    - a day with both counts on both sides;
    - only counted sets count: `completed && reps >= 1`, on strength entries;
    - catalog and own exercises use `GROUP_FALLBACK` through `musclesFor(e.workoutId, e.muscleGroup)`;
    - a leg day has a primary muscle in `quads|hamstrings|glutes|calves`; a chest/back day has one in `chest|lats|upper-back`.
  - missing-weekday:
    - no Sundays and no Tuesdays, Sat 6 and Mon 5, 5 weeks trained: Sunday, with `top` Sat 6 and Mon 5;
    - fewer than 4 trained weeks: none;
    - only one other weekday ≥ 3: none;
    - the pick order is Sunday, Saturday, then Monday→Friday.
  - unticked:
    - 17 unticked sets, 4 of them on dates ≥ today − 2: `sets: 13`, and `days` = the distinct dates;
    - 4 sets: none.
  - one-love:
    - `days ≥ 0.6 × gymDays` and `days ≥ 8` fires; 7 days doesn't;
    - grouped by `workoutId` across equipment variants;
    - `name` is the latest entry's snapshot name;
    - `next` is the second most frequent exercise, or null.
  - night-owl, in the caller's timezone (`h23`, on a day starting at 04:00):
    - a latest set at 22:29 / 22:30 / 03:59 / 04:00 gives no / yes / yes / no;
    - 00:15 counts as later than 23:50;
    - sets without `doneAt` are skipped.
  - ghost-week: the earliest 0-day week between two weeks with workouts; none at the start or the end of the period.
  - Priority order, at most 3; nothing fires → `[]`.
- [X] T036 [US2] Implement in packages/shared/src/domain/wrapped.ts:
  - `RoastEntry = SquadEntry & { muscleGroup?: MuscleGroup }`, which `isWorkoutEntry` still accepts.
  - `roastFacts({ entries, timezone, today, weeks })` and `pickRoasts(facts)` → `WrappedRoast[]` (the type via `import type` from contracts/wrapped.ts), per research R6 and data-model "Roast".
- [X] T037 [US2] In services/api/src/handlers/squad-wrapped-get.ts, when `you.total ≥ 1` and the period has weeks:
  - make one `deps.workouts.listEntriesInRange(caller.userId, period.start, period.end)` call;
  - map each `EntryItem` to a `RoastEntry` (`date`, `workoutId`, `name`, `kind`, `exerciseKind`, `muscleGroup`, `sets`);
  - set `roasts = pickRoasts(roastFacts({ entries, timezone: profile.timezone, today: localDate(now, profile.timezone), weeks: period.weeks }))`.
  - Only the caller's partition is read.
- [X] T038 [US2] Add to services/api/test/squad-wrapped-get.test.ts: roasts are the caller's own. Another member seeded with 19 chest/back days and 0 leg days gives the caller no `leg-day` roast.
- [X] T039 [P] [US2] Add the roast wording to apps/web/src/lib/plain.ts (FR-021–FR-023):
  - For each id: the big number, unit, sub, line and "Based on: …" text. Night owl's mentions sets with a saved time.
  - Weekday names (0 = Monday), `roastTime("23:48")` → "11:48 PM", and the week label "week of Dec 7".
  - The opt-in copy: "Want your year roasted?", **Roast me**, **Skip to my share card**, and the checklist "Never about your body, weight or food" / "Only you see it, unless you share a card" / "Turn it off any time".
  - The roast card controls: "Roast N of M", **Share this roast**, **Next roast** / **Wrap it up**, **Turn off roasts**, **Turn roasts on**.
  - "We looked hard. Nothing to roast. Annoyingly consistent."
  - Nothing about body, weight, appearance, food, calories, steps, health or other members.
- [X] T040 [US2] Create apps/web/src/components/wrapped/roast-cards.tsx:
  - `RoastOptIn`: Roast me / Skip.
  - `RoastCard`: "Roast N of M"; the big number in Plex 700, in turmeric; the unit, sub, line and "Based on"; **Share this roast**; **Next roast** or **Wrap it up**; **Turn off roasts**.
  - `NothingToRoast`, with no Share this roast button.
- [X] T041 [US2] Add the roast sequencing to apps/web/src/components/wrapped/wrapped-story.tsx with `useRoastChoice` / `setRoastChoice` (FR-024, FR-030, research R12):
  - For members with ≥ 1 workout day, the opt-in shows only while the choice is unset, and the roast cards (or "nothing to roast") only while it is on. 0-day members get neither.
  - **Roast me** saves on, re-derives the card list and goes to Roast 1.
  - **Skip** and **Turn off roasts** save off; the roast cards drop out and the player goes to the card after them. That card is Share once T047 adds it.
  - **Share this roast** goes to the share card with that roast selected; T047 wires this.

## Phase 6: User Story 3 – Share to Stories (P2)

**Goal**: the last card previews the 9:16 image (own place, days, anonymous race line, optional roast) and shares it.
**Independent test**: quickstart manual step 5 on iPhone Safari and the S25; desktop Firefox downloads the image; the dots test in T042.

- [X] T042 [US3] Add failing tests for `shareDots` to packages/shared/src/domain/wrapped.test.ts (FR-041, Q1):
  - positions are spaced evenly by final place (last = 0, 1st = 1);
  - tied runners share one spot;
  - the viewer is flagged `isYou`;
  - changing totals without changing places leaves the positions unchanged.
- [X] T043 [US3] Implement `shareDots(race, viewerId)` in packages/shared/src/domain/wrapped.ts. It never reads totals.
- [X] T044 [US3] Add to apps/web/src/lib/share-render.ts:
  - `loadShareFonts(root?: Element)`:
    - with no argument it behaves exactly as today: `ShareFonts` stays `{ sans, mono }` for the program finale and the day share;
    - with `root`, it also reads `--font-plex-sans-display` through `getComputedStyle(root)` (the variable is set on the Wrapped root, not on `body`), loads `700 40px <family>`, and returns it as `display`. Use an overload or a second function returning `ShareFonts & { display: string }`.
  - `drawWrapped(ctx, input: WrappedShareInput)`, per contracts/api.md "Share image":
    - the `DARK` palette and the safe areas: nothing important in the top 250 px or the bottom 340 px;
    - "2nd of 5 in my squad", the total workout days and "N weeks · N lead changes";
    - the race line: the viewer in turmeric, the others as unnamed grey dots at `dots[].x`;
    - the optional roast (big number and line), and `SHARE_SITE`;
    - big numbers in the display face at 700;
    - with `place: null` (hidden, not a runner, or < 2 runners): no place and no race line.
  - `exportWrapped(canvas)` → a `File` named `squadfit-wrapped-2026.jpg`, JPEG q0.9.
- [X] T045 [P] [US3] Add the share wording to apps/web/src/lib/plain.ts:
  - the chip labels "Race place", "Workout days" and "A roast";
  - **Share to Stories** and the download hint;
  - "<place> of <of> in my squad" and "N weeks · N lead changes";
  - "Couldn't make the image."
- [X] T046 [US3] Create apps/web/src/components/wrapped/wrapped-share.tsx (FR-040, FR-041), following the share flow in apps/web/src/components/program-finale.tsx:
  - A scaled 1080 × 1920 canvas preview, redrawn when the chips change. Fonts come from `loadShareFonts(rootEl)` with the Wrapped root element.
  - Chips:
    - "Race place", only when the viewer has a place and the race has ≥ 2 runners;
    - "Workout days";
    - "A roast", only when a roast is passed in;
    - no "Squad names" chip.
  - **Share to Stories**: `navigator.canShare({ files })` → `navigator.share`. An `AbortError` shows nothing; otherwise download the image and show the hint.
  - The image never carries another member's name, avatar or number (SC-005).
- [X] T047 [US3] Wire the share card in apps/web/src/components/wrapped/wrapped-story.tsx:
  - Share is the last card for members with ≥ 1 workout day; 0-day members get none.
  - While roasts are on, the "A roast" chip gets the roast chosen with **Share this roast**, or else the first roast (US3 AS2, AS3).
- [X] T048 [US3] Add the **Turn roasts on** link to apps/web/src/components/wrapped/wrapped-share.tsx and its handling to wrapped-story.tsx (FR-024, US2 AS6). It needs US2's `useRoastChoice` and the roast cards from T040–T041.
  - A small text link (`linkClass`), shown while the choice isn't on and the member has trained.
  - Tapping it saves on, inserts the roast cards (or "nothing to roast") before Share, and moves to the first of them.
  - Those cards lead back to Share, which now has the "A roast" chip.

## Phase 7: Polish & cross-cutting

- [X] T049 [P] Document feature 038 in CLAUDE.md:
  - Add a "SquadFit Wrapped (feature 038)" section covering:
    - the route `/wrapped`, outside `(app)`;
    - `GET /squad/wrapped` on `squad-raids`, and `pulse.wrappedOpen`;
    - the window constant, and the dev-only `WRAPPED_OPENS_ON` from `StageConfig`;
    - no stored data;
    - `.theme-dark` and its sync rule;
    - Plex 700 only on `/wrapped`;
    - the two phone keys, with the seen flag not written in preview;
    - share dots spaced by place;
    - never log names, days, roasts or entries.
  - Change the Layout table budget from 398 to 399.
- [X] T050 Review the new code:
  - no `console.*` in services/api/src/handlers/squad-wrapped-get.ts or apps/web/src/components/wrapped/ logs names, workout days, roasts or entries (FR-052);
  - runners never come from `visibleTo`;
  - nothing writes a new item (FR-050).

  Then run `pnpm check` and `pnpm synth`: the Api stack must be ≤ 500, expected 399.
- [ ] T051 Walk quickstart.md "Manual end-to-end" steps 1–8 on dev, using the admin preview and the open-date override. Include the 360 × 780 fit (SC-003), Reduce Motion, and the first-card time on 4G (SC-004).
- [X] T052 [US4] Open Wrapped by itself once per phone (FR-006): `autoOpen` on `WRAPPED_2026` in `packages/shared/src/domain/wrapped.ts`, `claimAutoOpen` and its test in `apps/web/src/lib/wrapped-flags.ts`, the load effect in `apps/web/src/components/squad-strip.tsx`, and the `from` parameter in `apps/web/src/app/wrapped/page.tsx` and `apps/web/src/components/wrapped/wrapped-story.tsx`.

## Dependencies & execution order

- **Setup (T001–T003)** → **Foundational (T004–T016)** → user stories.
- **US1 (T017–T024)** and **US4 (T025–T034)** depend only on Foundational. US4 doesn't need US1, but the MVP is both.
- **US2 (T035–T041)** depends on Foundational: the handler and the player. It follows US1 in the card order, since the roasts come after "Your race".
- **US3 (T042–T048)** depends on US1 for the place and race, and for the `buildRace` output the dots need. T042–T046 can start as soon as US1 is done. T047 and T048 also need US2: the roast chip, **Share this roast** and the **Turn roasts on** link (FR-024).
- US2's acceptance scenario 6 (the link) is verified once T048 is done.
- Within a story: domain tests → domain → handler → handler tests → copy → UI → player wiring.

## Parallel opportunities

- Setup: T001, T002 and T003 together.
- Foundational: T004, T005 and T006 together. T011, T012, T014 and T015 alongside the API tasks T008–T010.
- US1: T021 alongside T017–T020. T022 and T023 in parallel after T018 and T021.
- US4: the API and infra half (T025–T028) in parallel with the web half (T029–T033).
- US2: T039 alongside T035–T038.
- US3: T042–T046 in parallel with US2, once US1 is done.
- Polish: T049 at any time once the routes are final.

## Implementation strategy

1. **MVP = US1 + US4 (both P1)**: the race, a way in, and the date gate.
   - Dec 19–20: domain (T004–T007, T017–T018).
   - Dec 21–22: API, including the override (T008–T010, T019–T020, T025–T028).
   - Dec 23–24: the web race and the way in.
2. **Dec 25–26**: US2 (roasts), then US3 (share), with T048 last because it joins them.
3. **Dec 27**: polish (T049–T051).
4. **Rollout (owner, not tasks)**:
   - **28 Dec**: deploy dev and prod, web and API together. The pulse field defaults to false either way. Then run go-live check (a) (quickstart): the dev entry points with the override, and real data on prod through `?preview=1`.
   - **30 Dec, just after 00:00 squad time**: go-live check (b) on prod, signed in as a member.
   - There is no backfill or migration.
5. If time runs short: Wrapped is computed on read and nothing is stored, so anything after the MVP can ship in a normal deploy during the window (30 Dec – 31 Jan).
