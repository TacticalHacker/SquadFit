# SquadFit: agent guide

Social fitness & nutrition tracker for friend groups. The product input is [docs/prd.md](docs/prd.md);
the rules are in [.specify/memory/constitution.md](.specify/memory/constitution.md). Read both before
starting any feature.

## Workflow (Spec Kit)

Features are built only through the Spec Kit skills in `.claude/skills/`:

1. `/speckit-specify <one PRD feature area>`: creates branch `NNN-name` and `specs/NNN-name/spec.md`
2. `/speckit-clarify`: resolve open questions (PRD §5: scoring formula, streak rule)
3. `/speckit-plan`: research, data model (DynamoDB key patterns), contracts (zod), quickstart
4. `/speckit-tasks`, then `/speckit-analyze`
5. `/speckit-implement`

## Layout

| Path | What |
|---|---|
| `apps/web` | Next.js 16 App Router + Tailwind 4. Deployed to AWS Amplify Hosting (`amplify.yml`). See `apps/web/AGENTS.md`: read `node_modules/next/dist/docs/` before writing Next code. |
| `services/api/src/handlers/*.ts` | One Lambda per file, exporting `handler`. Thin: parse with shared schema → domain → DynamoDB → `json()`. |
| `packages/shared/src/contracts` | zod request/response schemas (single source of truth for the API). |
| `packages/shared/src/domain` | Pure, test-first domain logic (scoring, streaks, day boundaries, nudge limits). |
| `infra/lib` | CDK stacks: `data-stack` (DynamoDB + private avatar bucket), `auth-stack` (Cognito, no self sign-up), `api-stack`. Add a route with `route("<handler-file>", HttpMethod.X, "/path", { write, avatars })` in `api-stack.ts`; routes require a valid Cognito token unless `auth: false`. Serve another route from the same function with `route(...).also(HttpMethod.Y, "/other")` (same integration, auth and one API-scoped permission). **Api stack budget: 398 of CloudFormation's 500 resources** (Dec 2026); a new function costs 6, a route on an existing function 1. All functions log to one CloudWatch group, `/calci/<stage>/api` (one function: Logs Insights `filter @logStream like /<name>/`). |
| `infra/scripts/admin.ts` | Operator CLI: `pnpm admin create-user\|reset-password\|list-users`, and `pnpm admin ai-key issue\|revoke <user>` / `ai-key list` for AI client keys. |
| `apps/web/src/server` | Server-only code: Cognito `fetch` client, cookie helpers, API client (`apiFetch`), session DAL (`getMe`, `requireProfile`), Server Actions. `src/proxy.ts` gates routes and refreshes tokens. |

## Commands

```sh
pnpm dev            # Next.js on :3000
pnpm check          # typecheck + lint + test (all packages)
pnpm synth          # cdk synth for stage=dev
pnpm deploy:dev     # deploy Data + Api stacks to AWS (needs AWS creds)
```

AWS runs only in **ap-south-1** (`AWS_REGION` in `infra/lib/config.ts`): CDK stacks and every operator CLI client use it explicitly, never a region from the environment. `pnpm admin` defaults to `AWS_PROFILE=macmini-raj` when none is set and prints AWS's own error (e.g. an expired login) instead of guessing.

## Auth model (feature 001)

- Accounts are created by the operator (CLI) or an admin (panel, feature 015) only; no public sign-up. Users sign in with username + password (Cognito).
- The browser never sees tokens or calls the AWS API: Server Actions / Server Components call Cognito and the API from the Next server, with tokens in httpOnly cookies (`sf_at`, `sf_rt`, `sf_ch`; see `specs/001-user-accounts/research.md` R3).
- Read the session only inside `<Suspense>` (Cache Components). `getMe()` is memoised per request with React `cache()`, never `use cache: private`.
- Handlers get the caller from verified JWT claims (`getCaller`), and are written as `handle(event, deps)` so tests inject in-memory fakes (`services/api/test/fakes.ts`).
- API responses for other users must never include calorie target, timezone or username (see `PublicMemberSchema`).

## Conventions

- ESM everywhere; relative imports without extensions (bundler resolution).
- `@calci/shared` is consumed as TypeScript source (no build step).
- DynamoDB single table `pk`/`sk` + `gsi1pk`/`gsi1sk`; document key patterns in each feature's `data-model.md`.
- Never compute "today" in UTC; use the user's timezone (constitution §V).

## Theme ("Training Log")

- Colours exist only as CSS variables in `apps/web/src/app/globals.css` (light + OS dark mode). Tailwind's default palette is removed (`--color-*: initial`), so use the token utilities: `bg-paper|surface|surface-2`, `text-ink|ink-2|muted|faint`, `border-line|line-strong`, `accent`, `accent-soft`, `accent-fill` + `on-accent-fill`, `success|warning|danger` (with `/10`-style opacity for tints).
- Palette: warm paper (light) / desaturated espresso (dark), one turmeric accent. `--accent` is the text-safe shade (dark amber `#8A5A00` in light, `#FFBE0B` in dark); `--accent-fill` is always turmeric `#FFBE0B` with dark text. `--warning` is copper so it never reads as the accent.
- Accent hierarchy: solid `bg-accent-fill` only on the primary CTA (`buttonClass`); `text-accent`/`border-accent` for the selected day, active nav tab, rank #1, PRs and data marks; `bg-accent-soft` + accent border for selected chips and active reactions. Text links (`linkClass`) and past-day dots are neutral `ink-2`, never yellow.
- Reuse the class strings in `components/form-bits.tsx` (`buttonClass` = the one primary per section, `secondaryButtonClass`, `inputClass`, `cardClass`, `chipClass`, `segmentClass`, `notice*Class`, `iconButtonClass`). Focus rings are global (`:focus-visible`); don't add per-element outlines.
- Icons are `lucide-react` (size 16–20, `strokeWidth={1.75}`); no emoji as icons, no gradients, glows, blur or scale animations. Radius is 6–8 px (`rounded-md`/`rounded-lg`); `rounded-full` only for tiny badges/chips and avatars.
- Press feedback is colour on `:active` (touch has no hover). `BottomSheet` motion runs through the spring in `lib/spring.ts` (interruptible, velocity hand-off, momentum projection); close buttons in a sheet header must be `<SheetClose />` so the sheet slides out before `onClose`.

## Workouts (feature 002)

- Routes: `/workouts` (checklist, day nav, 7-day strip) and `/workouts/mine` (custom workouts); `/` redirects to `/workouts`. API: `GET /workouts`, `GET /workouts/summary`, `PUT|DELETE /workouts/entries/{date}/{workoutId}`, `POST|PUT|DELETE /workouts/custom[/{id}]`.
- "Today" and the edit window (today + 2 previous days, `DAY_LOCKED`) are computed only on the server from the profile timezone (constitution V); the client never decides what is editable.
- `buildDayView` / `applyChange` in `packages/shared/src/domain/day-view.ts` are used by the server and the optimistic client; keep them the single source of calorie and total math.
- Entries snapshot name and rate so later edits never change past days. Feature 007 removed the built-in activity list: activities are the member's own only, and old `std-*` entries show as removed rows that still count.

## Nutrition (feature 003)

- Routes: `/food` (day view: ledger, five meals in `MEALS` order with labels in `MEAL_LABEL` — Breakfast, Lunch, Dinner, Snacks, Pre-workout — add panel) and `/food/mine` (own foods). API: `GET /food`, `GET /food/recent`, `POST|PUT|DELETE /food/entries/...`, `GET|POST|PUT|DELETE /food/foods[/{id}]`.
- Today, the 3-day edit window, calories and macro math are server-authoritative; list entries (built-in or own food) always follow servings × the entry's own rate snapshot, typed entries are free-form. Macros are all-or-none.
- `buildFoodDay` / `applyFoodChange` in `packages/shared/src/domain/food-day.ts` are shared by the server and the optimistic client. The ledger is derived on read: burned comes from the workout entries of the same day, remaining = target − (eaten − burned). It is informational; scoring is feature 004.
- Built-in foods are code (`STANDARD_FOODS`, 40 items); recent foods are derived from the last 90 days of entries.

## AI Coach / MCP (feature 004)

- `POST /mcp` (`services/api/src/handlers/mcp.ts`) is a stateless MCP server (Streamable HTTP, JSON responses) with **no Cognito authorizer**: the handler checks an operator-issued bearer key (`sfk_...`, only its SHA-256 is stored; helpers in `@calci/shared/ai-credential`, server/CLI only, never import in the web bundle). One key per member; `pnpm admin ai-key issue` rotates.
- Tools (`services/api/src/lib/mcp/tools.ts`, writes in `writes.ts`): see feature 007 for the current list. They act only as the key's member and never take a user id. No leaderboard tool: the squad boards (feature 010) are for members in the app only.
- Items: `USER#<sub>/COACH#<date>` (one AI note per day; v2 format since feature 007), `MCPCRED` + `MCPTOKEN#<hash>` (keys), `MCPRATE#...` counters with a table `ttl` (60 requests/min per member).
- Profile gained an optional `dailyProteinTarget`; the food ledger carries `proteinTarget`.
- Never use `dangerouslySetInnerHTML` for AI text; render it as plain text.
- Never log the key, note text or entries.

## Photo food log (feature 005)

- A photo meal is a food entry with `source: "photo"` and `photo.status`: `pending` → `ai` (written by the member's AI agent through MCP) or `manual` (member fills it in) → `edited` (member corrects). Pending entries have `calories: 0`, count in **no** total (`buildFoodDay` skips them) and are reported as `ledger.pending`. Stored flat on the item as `photoKey`, `caption`, `photoStatus`; recent foods ignore photo entries.
- Add: `POST /food/photos/{date}` (the browser shrinks to JPEG ≤ 1.5 MB with `lib/photo-reduce.ts`, sends base64 through a Server Action; `next.config.ts` raises `serverActions.bodySizeLimit` to 3 MB). The API trusts magic bytes (`sniffImage`), not the declared type. Edit/delete use the existing `PUT|DELETE /food/entries/...`; delete also removes the picture.
- Pictures are private objects `food-photos/<sub>/<entryId>.jpg|webp` in the same bucket as avatars; each function gets S3 access to that prefix only (`photos: "read"|"readwrite"` in `api-stack.ts`). Views carry 1-hour signed URLs; the MCP agent receives the bytes as an MCP image, never a URL.
- MCP tools (feature 004 server): `list_pending_food_photos`, `get_food_photo` (image), `submit_food_estimate` (only while `pending`, only on editable days). Status changes use `FoodRepo.updateEntryIf` (conditional on `photoStatus`) so the member and the agent can never both win; a lost race is a 409 on the web.
- Never log captions, photos or estimates.

## Gym logger (feature 006)

- Route `/workouts/gym` is the default Workouts tab ("Gym | Activities" in `WorkoutsTabs`; `/` and the Workouts nav link land there; `?date=` kept; `?open=<exerciseId>` opens a drawer). API: `GET /workouts/gym`, `PUT|DELETE /workouts/gym/entries/{date}/{exerciseId}`, `POST|PUT|DELETE /workouts/gym/exercises[/{id}]`.
- A gym entry is a workout entry: `USER#<sub>/ENTRY#<date>#<exerciseId>` with `kind: "gym"`, so day totals, the strip, the food ledger's burned and AI history include it automatically. It also sets `gsi1pk = GYM#<sub>#<exerciseId>`, `gsi1sk = <date>` for "last time" lookups. Own exercises: `GYMEX#gc-<uuid>` (max 50, never Cardio).
- Ids: built-in `gx-<slug>` (`GYM_EXERCISES`, 54 items), own `gc-<uuid>`. Feature 002's entry routes return 404 for these ids.
- `gymTotals` / `cardioTotals` in `packages/shared/src/domain/gym.ts` are the only gym math (2.5 min/set, 15 kcal/set, ticked sets only since feature 025); the server recomputes and rejects client totals. `drawerReducer` (`gym-drawer.ts`) drives the steppers.
- Save/remove return `GymSaveResult` (no per-exercise "last" fan-out); the client keeps its `last` values.
- "Last time" on `GET /workouts/gym` reads one item, `USER#<sub>/GYMLAST` (latest 3 entries per exercise, `buildGymLastIndex` / `pickGymLast`), rebuilt by `refreshSquadStats` and the backfill. It falls back to a per-exercise `gsi1` query only when the item is missing or a past day is older than every kept entry.
- Weight steppers follow `stepWeight`: 2.5 kg steps to 25 kg, then 5 kg.
- Lambdas default to 1024 MB (`fnDefaults` in `api-stack.ts`).
- Unsaved drawer values are drafts in `localStorage` (`sf:gymdraft:v1:<username>:<date>:<id>`, `lib/gym-draft.ts`), read via `useSyncExternalStore`, never sent to the server.
- Treadmill details: built-ins with `treadmill: true` (Incline Treadmill Walk) accept optional `inclinePct` (0–15, 0.5 steps) and `speedKmh` (0.5–25, 1 decimal) on the cardio PUT and MCP `upsert_workout_log`; stored flat on the entry, shown in the drawer and "last time". With both logged, calories use the ACSM treadmill equation at the member's effective body weight (`treadmillCalories` / `cardioEntryTotals` in `domain/gym.ts`; walking below 8 km/h, running at or above; server-computed in `gym-save.ts`, previewed in the drawer from `GymView.bodyWeightKg`); with either missing, minutes × rate. Other exercises get 400.
- Never log sets, weights or exercise names.

## AI Coach v2 (feature 007)

- MCP tools: `get_full_context` (profile incl. body weight, all logs with `logId`, totals incl. gym volume, streak, `leaderboard: null`), `get_user_history`, `update_workout_calories`, `upsert_workout_log`, `upsert_food_log`, `post_overall_coach_note`, `update_user_targets`, plus the photo, activity and weight tools. `post_daily_coach_note` is retired (always errors). AI writes are limited to the member's edit window (today + 2 previous days).
- `logId = "<date>#<id>"` (`formatLogId` / `parseLogId` in `@calci/shared`), id = workout `workoutId` or food `entryId`.
- AI writes go through the same services as the HTTP handlers: `lib/gym-save.ts` (`saveGymEntry`) and `lib/food-write.ts` (`createFoodEntry`, `patchFoodEntry`). Don't duplicate validation in tools.
- Workout entries may carry `aiNote` (≤ 120 chars): set by `update_workout_calories` through `WorkoutRepo.setAiAdjustment`, conditional on the `updatedAt` the agent read. Any member edit clears it (`updateEntryMinutes` removes it; gym saves are full puts). Totals are derived on read, so nothing else needs updating.
- Coach note v2 at `COACH#<date>` with `format: 2`: headline (≤ 65), status `on_track|needs_attention|pr_alert`, ≤ 3 highlights, ≤ 3 actions `{text, done}`. Items without `format: 2` read as no note. Ticks: `PUT /coach-note/{date}/actions/{index}` with `noteUpdatedAt` (409 if the note was replaced). `GET /coach-note` returns `{ note, metrics }` (net kcal, protein, gym volume computed live).
- Web: `PulseBar` under `DayStrip` on both Workouts tabs (inline card ≥ 640 px, `BottomSheet` on phones); `AiBadge` next to AI-adjusted calories. Food has no coach block.
- Profile `bodyWeightKg` (20–400, 1 decimal; 75 default via `effectiveBodyWeight`), edited in Settings only; never in public views.
- Never log notes, reasons, action items, body weight or entries.

## ChatGPT connector (feature 008)

- ChatGPT custom connectors can't send headers, so `ANY /mcp/{key}` (same Lambda, no authorizer) accepts the member's `sfk_` key as the last path segment (`parsePathKey`). The header still wins when present. Use "No authentication" in ChatGPT with URL `<api>/mcp/<sfk_key>`.
- The URL is a secret: never log request paths in the MCP function, and don't add API Gateway access logs without redacting `/mcp/{key}`.

## Public landing page (feature 009)

- `/` is public and static (`apps/web/src/app/page.tsx`, parts in `app/_landing/`). The proxy sends anyone with a session from `/` and `/sign-in` to `/workouts/gym` before rendering, so the page never reads cookies. Members-only pages still redirect to `/sign-in?next=...`. Link to `/workouts/gym`, not `/`, from inside the app.
- Anonymous API routes (no authorizer), called only from the Next server via `publicFetch` (`server/public-api.ts`): `GET /public/pulse` returns only `{ lifters, workoutsLast7Days, computedAt }` (constitution VI 2.2.0 allows exactly these; `PulseResponseSchema` is strict; last 7 days in each member's timezone). `POST /public/waitlist` takes `{ name, email, primaryGoal, website }`.
- Waitlist items: `WAITLIST` / `<iso>#<email>` plus guard `WAITLISTEMAIL#<email>` / `E` (one transaction, dedupe). Honeypot `website`, and rate counters `PUBRATE#ip#<sha256>#<hour>` (5/h) and `PUBRATE#all#<hour>` (30/h) with `ttl`. New, duplicate and honeypot submissions all get the same 202. The Server Action forwards the visitor address as `x-sf-client-ip`.
- Operator: `pnpm admin waitlist list`. Never log names, emails, goals or addresses.
- The preview mockups are static copy; the Squad tab shows the weekly league (points, workout-day streaks), never real members. Nudges have not shipped, so the mock shows none.

## Squad leaderboard (feature 010)

- The `/squad` page, boards, `GET /squad/leaderboard` and high-fives described in 010/011 were replaced by feature 013 (below); the rules, stats rebuild and jump rule here still apply. API kept: `GET /squad/feed`, `PUT /me/squad`, `PUT /workouts/gym/entries/{date}/{exerciseId}/confirm`.
- Rules live in `packages/shared/src/domain/squad.ts` + `week.ts` (pure, test-first): weeks are Mon–Sun on the member's local entry dates; a week is hit when workout days ≥ its target (ended weeks keep the target they were stored with); a workout day = gym strength with a completed set, gym cardio, or any activity entry; working set = completed, reps ≥ 1, weight > 0; e1RM (Epley) only for 1–10 reps; first log of an exercise is a baseline, not a PR; at most one PR per exercise per day.
- **Jump rule**: a set more than 50% **and** more than 20 kg above the previous best is excluded and flagged (`stats.flags`, `jumpFlag` on the gym entry view, "Unusual jump" note + **Looks right** in the drawer). `PUT …/confirm` sets `jumpConfirmedAt` (conditional on `updatedAt`); a full gym save never copies it, so an edit re-evaluates. The backfill trusts history (`trustedBefore`).
- **Compute on write**: `refreshSquadStats` (`services/api/src/lib/squad-stats.ts`) rebuilds a member's `USER#<sub>/SQUADSTATS` item and diffs their `FEED#<eventId>` items from *all* their entries. `safeRefresh` is called after `saveGymEntry` (HTTP and MCP `upsert_workout_log`), gym delete, activity create/delete, jump confirm and `PUT /me/squad`; it never throws (the write already succeeded) and logs only the error name. Anything that depends on "today" (current streak, in-progress week, consistency, period filters) is computed on read from the stored weeks/day bests.
- Items: `SQUADSTATS` (versioned put, one retry), `FEED#<eventId>` with `gsi1pk = SQUADFEED#global`; reactions per feature 013. Event ids: `pr#<exerciseId>#<date>`, `wk#<weekStart>`, `first`. An event that is no longer true is deleted with its high-fives. `squadId` ("global") is in every key so more squads can be added later.
- Profile gained `weeklyTarget` (1–7, default 3), `leaderboardVisible` (default true), `shareBodyWeight` (default false); Settings "Squad" section. Hidden members are dropped on the server before ranking (they still see the page, unranked, with a notice). Responses use the strict `SquadMemberSchema` (userId, displayName, avatarUrl, isYou): never body weight (only an opt-in e1RM ÷ weight ratio, from a *saved* weight), timezone, username or calories. Constitution VI 2.3.0 allows this.
- The streak is counted in workout days since feature 024 (see below).
- Operator: `pnpm admin squad backfill` builds stats for every member from history, trusts it, creates **no** feed items, and is safe to re-run (run it once after deploying). Never log entries, sets, weights, names or feed text.

## Member profiles + shared nutrition (feature 011)

- Routes: `/squad/[memberId]` (header, PR board, 12-week heatmap, paged timeline; own profile links to Settings), a one-time sharing card on `/squad`, and Today's workouts (now `/squad/today`, feature 013). API (all Cognito): `GET /squad/members/{id}`, `/timeline?cursor=`, `/days/{date}`, `GET /squad/today?date=`; `PUT /me/squad` also takes `nutritionSharing` and `dismissPrompt`.
- **Two choke points, never bypass them**: `lib/member-access.ts` `resolveMember` (missing, malformed and hidden members all return the same 403 `MEMBER_PRIVATE`; yields the nutrition level) and `nutritionFor` in `packages/shared/src/domain/nutrition-share.ts` (level `off` → the `nutrition` key is absent; `totals` → fixed totals shape; `meals` → adds meals and photo URLs). Every response goes through a strict schema in `contracts/squad-profile.ts`. Photo links are signed only at `meals`, and the list endpoints (`/squad/today`, leaderboard rows) never carry meals.
- Profile attributes `nutritionSharing` (`off` default, `totals`, `meals`) and `nutritionPromptSeen`. Nutrition is computed on read, so a level change applies to past days at once; a member hidden from the leaderboard shows no nutrition at any level.
- Day cards: `buildDayCard` / `pageTimeline` / `heatmapCells` in `domain/member-profile.ts`. Heatmap levels come from daily active minutes (`heatLevel`: <20, 20–39, 40–59, 60+); cells carry `minutes`, and `kcal` only when the viewer's nutrition level isn't `off`. The web `Heatmap` owns the section heading and its hover/tap/arrow-key readout (`heatDayLine` in `plain.ts`). A day has one gym session (all gym exercises) plus one session per activity entry. Timeline pages are 10 workout days, cursor = the oldest date shown (exclusive).
- Workout-day reactions (feature 013) use a feed item with event id `day#<date>` (`<author>~day#<date>` in the reaction endpoints). The item is created lazily on the first reaction, written without `gsi1pk` (so it never lists in the feed) and removed by `refreshSquadStats` when the date stops being a workout day.
- Protein days board (feature 013): ranks only on days hitting the member's own *confirmed* protein target (`hitDays`, `rankNutrition`); members at `off`, hidden, unconfirmed or without a target are absent. Never rank, sort or label by calories in, burned or deficit. Burned calories always show `~`, plus "adj." when any workout that day has an `aiNote`.
- Feed: `protein_streak` items (`FEED#protein7#<endDate>`) are kept true by `lib/protein-events.ts` (`safeRefreshProtein`, called after food writes, protein target and sharing changes); the feed also drops them at read time for hidden or `off` authors.
- Never log meals, captions, photo keys, sets or names.

## Health activity sync (feature 012)

- Daily steps (+ optional active kcal, distance km) from Apple Health: item `USER#<sub>/ACTIVITY#<date>` (member's local date), written with a full put so the latest write wins and values are never added. One save path, `lib/activity-write.ts` (`saveActivity`), used by both routes; parsing, validation, the board and the 7-day run are pure in `packages/shared/src/domain/activity.ts` (steps 0–100,000, kcal 0–5,000, distance 0–150 km, date ≤ today and ≥ today − 30 in the member's timezone; any bad day refuses the whole request with "18 Nov: …" messages).
- Routes: MCP tools `upsert_daily_activity` / `get_daily_activity` (source `mcp`), and `POST /integrations/activity` (no authorizer) for an iPhone Shortcut or Health Auto Export (detected by `data.metrics`; samples summed per day within one request, mi/kJ converted). That route accepts only a member's `sfh_` Health sync token (`parseHealthBearer`); the MCP route accepts only `sfk_`, so neither works on the other. 60 requests/hour per member (`HEALTHRATE#<sub>#<hour>`), 1 MB body, 401/413/422/429.
- Tokens are member self-service from Settings: `POST|DELETE /me/health-token` (shown once; `HEALTHTOKEN#<hash>` + `USER#<sub>/HEALTHCRED` with `lastUsedAt`), status `GET /me/health-sync`. Profile gained `dailyStepGoal` (default 8,000) and `shareSteps` (default on) via `PUT /me/steps`. Web env `HEALTH_SHORTCUT_URL` (optional, https only) shows the "Add the SquadFit Shortcut" button.
- Privacy gate: `stepsShared` / `stepsVisibleTo` in `lib/member-access.ts` (visible on the leaderboard AND sharing steps), and squad handlers get steps only through `stepsFor` in `lib/member-view.ts` (or the `stepsShared`/`stepsVisibleTo` gate). Steps appear on day cards, Today's rest-day cards (`restDays`) and the monthly Steps board (average over synced days, no-data members absent). Active kcal and distance appear only in `MemberProfile.steps` (profile chart) and are never ranked (constitution VI 2.5.0).
- Feed `step_streak` items (`FEED#steps7#<endDate>`) are kept true by `lib/step-events.ts` (`safeRefreshSteps`, after activity writes, `PUT /me/steps` and `PUT /me/squad`); `refreshSquadStats` leaves them alone.
- Never log tokens, request bodies, steps, calories or distances.

## Squad v2 (feature 013)

- **Feature 026 replaced the monthly boards, `GET /squad/boards`, `/squad/boards/[board]`, PR feed cards and the "This month | Hall of Fame" control** (see below). Still current here: reactions, clubs, months in `SQUADSTATS`, targets confirmation, wording in `plain.ts`, Hall of Fame records (now `/squad/records`).
- `/squad` (before 026): targets/nutrition prompts and hidden notice, latest 5 feed items (`GET /squad/feed?limit=5`, "See all" → `/squad/feed`, "See today's workouts" → `/squad/today`), one segmented control **This month | Hall of Fame** (`?view=fame`), then board cards (top 3 + "You · #N"). Full list: `/squad/boards/[board]` (`?sort=pct` for PR jump, `?lifts=4` for Big 4). No date picker, period row, tab row or explanation paragraphs: use `InfoTip` ((i) → one sentence in a `BottomSheet`).
- API (all Cognito): `GET /squad/boards` (every board's **full** ranked list; alternate orders carry their own server rank `pctRank`/`big4Rank`), `GET /squad/hall-of-fame`, `PUT|DELETE /squad/feed/{id}/reactions/{fire|muscle|crown}`, `PUT /me/targets` (`{ dailyCalorieTarget, dailyProteinTarget|null }` confirms, `{ dismiss: true }` hides the prompt). Removed: `GET /squad/leaderboard`, the high-five routes.
- Board registry: `packages/shared/src/domain/boards.ts` (`BOARD_DEFS`, one rank function each, `buildSquadBoards`, `buildHallOfFame`, `clubOf`, `monthDates`, `squadMonth`). Adding a board = one `BOARD_DEFS` entry + rank function + `SquadBoardSchema` variant (`contracts/squad-boards.ts`) + `BOARD_COPY` entry. Boards: workouts, streak (not monthly), improved (sessions whose top set beat the previous session of that exercise: more weight at ≥ reps or more reps at the same weight; first sessions and cardio never count), steps (ranked from 3 synced days), prJump (built-in bench/squat/deadlift/OHP/row/pull-ups; this month's best estimate − best before this month; first-ever logs are not jumps), strength (best-ever Big 3; missing a lift = unranked, listed last), protein.
- Months: `SQUADSTATS.months["YYYY-MM"] = { workoutDays, liftsImproved }` and `lifts[id].monthBests` cover all history, bucketed by the entry's own local date; the *current* month comes from the squad timezone (`SQUAD#global / SETTINGS.timezone`, default Asia/Kolkata, `pnpm admin squad timezone <IANA>`). Streaks and day boundaries keep each member's timezone.
- Club badges (225/300/400/450/500 kg, est. Big 3): `SQUADSTATS.badges` (club → date first reached); feed events `badge#<club>` go through the normal feed diff, so they post once and disappear if no longer true; the backfill seeds them.
- Reactions: `RX#<eventId>#<type>#<reactorSub>` + counts `rxFire|rxMuscle|rxCrown` on the feed item, one transaction per toggle; never on your own items. `reactionsView` (`lib/member-view.ts`) builds the response shape. `pnpm admin squad migrate-reactions` turned `HI5#` items into 💪 (safe to re-run).
- Targets confirmed: profile `targetsConfirmedAt` (set by every profile save, `setTargets`, MCP `update_user_targets`) and `targetsPromptDismissed`. `nutritionOn(owner, viewerId, …)` nulls an unconfirmed member's targets for everyone else; unconfirmed members are off the Protein days board and earn no protein streak.
- Wording: every squad-area phrase and formatter lives in `apps/web/src/lib/plain.ts` (no "e1RM", always units, "per dumbbell", zero streak hidden). Change wording there, not in components.
- Rollout: deploy, `pnpm admin squad migrate-reactions`, then `pnpm admin squad backfill`.
- Total weight lifted is never a board: profiles show this week vs last week (`weekVolumes`, `weightLifted` on `GET /squad/members/{id}`).
- `shareBodyWeight` is shown in Settings as "Share my weight trend with the squad" (feature 017). The e1RM ÷ body weight ratio is still not shown anywhere; if it returns, decide whether it needs its own switch.

## Bodyweight (feature 014)

- Bodyweight lives under Squad since feature 017 (no longer on `/food`): `BodyweightCard` on `/squad/weight` (Me): latest weight, **Log weight** sheet (`weight-sheet.tsx`: day chips for the edit window, ±0.1 steppers via `stepWeightKg`, `inputMode="decimal"`, the day's entries with delete) and the Apple Health-style chart (`weight-chart.tsx`, hand-written SVG, W | M | 6M | Y, scrubbing via `nearestSlot`, "7-day trend" chip stored at `sf:weighttrend:v1`).
- API (Cognito, owner-only): `GET /me/weight?range=`, `POST /me/weight?range=` (`{ weightKg, date? }`, 409 `DAY_LOCKED` / `DAY_FULL` at 10 a day), `DELETE /me/weight/{date}/{entryId}?range=` (idempotent). Writes return the fresh `WeightView`; Server Actions in `server/actions/weight.ts`.
- Items `USER#<sub>/WEIGHT#<date>#<entryId>`, id = save time (`yyyyMMddTHHmmssSSSZ`) + 6 base36, so key order is date then save time and the latest is one descending query; a backfill never wins over today.
- `lib/weight-write.ts` is the only write path. After every create/delete `syncProfileWeight` sets profile `bodyWeightKg` to the latest entry (left alone when none remain; best effort, repaired by the next write). `PUT /me/profile` with a *changed* weight records an entry for today; `null` is ignored once weigh-ins exist. Treadmill calories, MCP and the squad ratio keep reading `bodyWeightKg`.
- All chart math (`rangeWindow`, `buildWeightView`, `weightAxis`, `latestEntry`) is in `packages/shared/src/domain/bodyweight.ts`: day average = mean of entries, slot average = mean of day averages, trend = 7-day mean of day averages (W/M, with a 6-day lead-in), axis `[floor(min−1), ceil(max+1)]` with 3–4 lines.
- Never log weights; weigh-ins never appear in squad (except feature 017's kg change), public, feed or share responses; MCP gets only the key member's own (feature 017).

## Squad weight trend (feature 017)

- `/squad` has a compact `BodyweightSquadCard` under "Latest" (own latest weight, sparkline, **Log weight**, link to `/squad/weight`). `/squad/weight` = SegmentLinks **Me | Squad** (`?view=squad`): Me = the 014 `BodyweightCard`, Squad = `SquadWeightChart` (one line per member, one in focus, tap a row to switch).
- `GET /squad/weight?range=` (Cognito): members with profile `shareBodyWeight` (Settings "Share my weight trend with the squad", default off) who are visible to the caller, each as `deltas` (kg change per slot from their first slot with data, `weightChangeLine` in `domain/bodyweight.ts`) and `change`; at least 2 slots with data. The window is the caller's. Strict `SquadWeightSchema`: never absolute weight (constitution VI 2.6.0).
- MCP (`lib/mcp/weight.ts`): `get_weight_log` (`range` W|M|6M|Y: latest, summary, slots with data, and raw weigh-ins for W/M) and `log_weight` (`{ weightKg, date? }` through `weight-write.ts` `logWeight`, edit window, syncs profile `bodyWeightKg`). Own weight only; the squad trend is not exposed to agents.

## Exercise admin (feature 015)

- Admin = Cognito group `admin` (CDK `CfnUserPoolGroup` in `auth-stack.ts`), managed with `pnpm admin admins add|remove <username>` / `admins list`. The access token's `cognito:groups` (string `"[admin]"` from the HTTP API authorizer, or an array) becomes `Caller.isAdmin` (`isAdminClaim`); `GET /me` returns the caller's own `isAdmin`. Members sign in again to pick it up; removal takes effect on the next token refresh (≤ 1 h).
- Web: `/settings/admin` (`notFound()` unless `me.isAdmin`; link in Settings only for admins), `components/admin-exercises.tsx`, Server Actions in `server/actions/admin.ts` (`refresh()` after writes). API (Cognito + `requireAdmin` → 403 `FORBIDDEN`): `GET|POST /admin/exercises`, `PUT /admin/exercises/{id}` (rename/regroup/retire/restore, conditional on `updatedAt` → 409 `STALE`), `POST /admin/exercises/{id}/merge`.
- Items: `GYMCATALOG / EX#<gx-id>` (status `active|retired`, created/updated by + at; max 200) and name guard `GYMCATALOGNAME#<normalized name> / N`, written in one transaction. Ids are `gx-<slug>[-n]` and never change; retired = hidden, never deleted, name stays reserved. Built-ins are not editable (404).
- The library = `GYM_EXERCISES` + active catalog (`buildLibrary`), read through `getLibrary(deps)` (`lib/gym-library.ts`, 2-minute per-container cache, built-ins only on a read error). Always pass the library to `findGymExercise`, `isExerciseNameTaken`, `findGymExerciseByName` and `buildGymView`; only `boards.ts` keeps `GYM_EXERCISES` (Big 3 / PR-jump lifts are built-ins). Catalog exercises show `isBuiltIn: true`; a retired one saves only on a day that already has its entry (snapshot fallback).
- Merge: `lib/gym-merge.ts` (`findOwnMatches`, `mergeInto`) is shared by the panel and `pnpm admin gym merge` (which now accepts catalog targets). Days move with sets/`updatedAt`/`aiNote`/`jumpConfirmedAt` kept; a day that already has the target is skipped and the own exercise kept; squad stats are refreshed. The panel only ever sees counts.
- Members (Story 5): `POST /admin/users` `{ username }` creates a Cognito account (`AdminCreateUser`, no message) and returns `{ username, temporaryPassword }` once; the panel's Members section shows it with a Copy button. Only that function has `USER_POOL_ID` and a `cognito-idp` permission (`AdminCreateUser` on this pool; stack test enforces it). `generateTempPassword` lives in `services/api/src/lib/temp-password.ts` (the CLI re-exports it). Password resets stay on the CLI.
- Member-made (Story 6): `GET /admin/exercises` also returns `memberExercises` (own exercises not taken by the library or any catalog row, grouped by `exerciseNameKey`: name, group, member and day counts, never who). Each row carries a `suggestion` from `suggestLibraryMatch` (`domain/exercise-match.ts`, deliberately cautious: equipment/angle clashes, weak overlap and ties give none). **Add to library** (`promoteExercise`) = `POST /admin/exercises` with that name, then the merge; **Merge**/**Merge into…** (`mergeMemberExercise`) = `POST /admin/exercises/{target}/merge` with `{ sourceName }`. Never show member usernames there. Gym name matching everywhere uses `exerciseNameKey` (case, spacing and punctuation ignored), not `normalizeWorkoutName`.
- Never log member ids, usernames, temporary passwords, own-exercise names, sets or weights from admin code.

## Share a workout day (feature 016)

- Share button (`components/share-button.tsx`) on the Gym tab when the day has a completed set or cardio, and on the member's **own** profile day cards (`!card.canReact`). It lazy-loads `share-sheet.tsx` (`BottomSheet`): live 9:16 preview, templates Card | Photo | Sticker, Add photo (drag/pinch/slider), "Show" chips, Share (`navigator.share` with a file; `AbortError` = cancelled, no message) or Download + hint, and "Post to squad feed".
- Figures come only from `GET /me/share/{date}` (own day, works while hidden; strict `ShareSummarySchema`: never calories, body weight or targets), built by `buildShareSummary` in `packages/shared/src/domain/share-card.ts`. "Lifts improved" per day reads `SQUADSTATS.lifts[id].improvedDays` (old stats read as 0 until the next write or `pnpm admin squad backfill`).
- The image is drawn in the browser only (`lib/share-render.ts`, 1080 × 1920, nothing important in the top 250 / bottom 340 px, Plex Sans from the next/font CSS variables after `document.fonts.load`). The Card uses the dark tokens copied in `share-render.ts`; keep them in sync with `globals.css`. Photos are decoded with orientation and shrunk to ≤ 2160 px (`lib/share-photo.ts`) and never uploaded unless "Also post this photo to your squad" is ticked. Output: JPEG q0.9 (Card, Photo), PNG (Sticker), `squadfit-<date>.jpg|png`. Wording lives in `plain.ts`.
- Feed posts reuse `USER#<sub>/FEED#day#<date>`: `PUT /squad/posts/{date}` (`{ photo: "keep" | "remove" | { data } }`, 403 `HIDDEN` for hidden members, 404 `NOT_A_WORKOUT_DAY`) upserts `gsi1pk`/`gsi1sk` (first post time), `postedAt`, optional `photoKey`; `DELETE` unlists and deletes the photo but keeps reactions. `GET /squad/feed` lists posted `workout_day` items with a `workout` block computed on read (no steps or streak; PRs on built-in lifts only). The lazy reaction target is created with `putFeed(..., { ifAbsent: true })` so it never overwrites a post.
- Posted photos: private `share-photos/<sub>/<date>.jpg|webp` (`SharePhotoStore`), signed 1-hour links in the feed only. Grants: `sharePhotos: "readwrite"` on the post routes, `"read"` on `squad-feed-get`, `"delete"` on the gym/activity entry writes and merge (`refreshSquadStats` deletes the photo of a day that stopped being a workout day, best effort; MCP has no delete grant).
- Rollout: deploy, then `pnpm admin squad backfill`. Never log photos, figures or entries.

## Muscle heatmap (feature 018)

- Gym tab only: `MuscleHeatmap` (`components/muscle-heatmap.tsx`, figure in `muscle-figure.tsx`, original hand-drawn SVG) under the "X min · Y kcal burned" row, hidden when the day has no logged strength set. Computed in the browser from the `GymView`; no API, data or MCP change, and never shown in squad, share or public views.
- Rules in `packages/shared/src/domain/muscle-map.ts`: 15 regions, `MUSCLE_MAP` (every built-in strength exercise: primary ×1, secondary ×0.5; side delts count as front delts), `GROUP_FALLBACK` for catalog/own exercises, a set counts when ticked and `reps >= 1` (feature 025), `heatStep` 0 / <3 / <6 / ≥6. A new built-in strength exercise needs a `MUSCLE_MAP` row (the test enforces it).
- Colours: `--heat-0..3` in `globals.css` (`fill-heat-N`), derived from `--surface-2` and `--accent` via `color-mix`.
- "Show exercises" sets a region filter in `GymScreen` (`exercisesForRegion`, done-today first, removable chip); a pill, a search, a new own exercise or another day clears it, a save does not.

## PR badge (feature 019)

- **One PR definition** in `packages/shared/src/domain/pr.ts` (pure): Weight PR (heavier than any counted set) > Rep PR (weight ≥ 80% of the best weight and more reps than ever at that weight or heavier, via the `frontier`) > e1RM PR (Epley, 1–10 reps only). Ties never count, the first session is a baseline, 0 kg never counts (no bodyweight flag yet). `walkLift` (`squad.ts`) and the drawer both call `classifySet` / `pickTopPr`, so the badge, `prDays`, profile PR boards, share cards and feed `pr` items agree. The jump hold (>50% **and** >20 kg, `isSuspicious`, moved here with `e1rm`) is unchanged: the drawer shows "Big jump — typo?" and nothing is stored until **Looks right**.
- Records: `PrDay` gained `type`, `gainReps`, `records[]` (`type`, `value`, `previous`, `weightKg`, `reps`, `setIndex`, `achievedAt`); feed payload gained `type`, `gainReps`. No new items.
- Bests: `SQUADSTATS.lifts[id].prBase = { all, before, complete }` (bests before each of the latest `GYM_LAST_KEEP` entry dates), stats flag `prRules: 1`. `loadGymView` reuses its stats read: `GymExerciseView.bests` via `bestsBefore` (null = unknown → no badge; missing lift on new-format stats = baseline; cardio null). `GymSaveResult` gained `prs` and `streakWeeks` for the toast.
- Web: `previewPr` runs on every drawer change (no request); `PrSummaryLine` (`pr-badge.tsx`) replaces the line above Save at fixed height (fade only, no scale), ★ on the PR set, `prHaptic` (`lib/haptics.ts`) fires inside the tap, a polite sr-only region announces. `Toast` (`toast.tsx`) in `GymScreen`, 3 s. Wording in `plain.ts` (`prBadgeText`, `prAnnounce`, `prToast`, feed Rep PR line).
- Rollout: deploy, then `pnpm admin squad backfill` (historical Rep PRs are seeded, so none post). Never log sets, weights or PRs.

## Squad volume raid (feature 021)

- A raid is an admin-set squad volume target (weight × reps) between two instants in the squad timezone. Rules are pure in `packages/shared/src/domain/raid.ts`: `raidStatus` derives draft/scheduled/live/won/ended/cancelled **from the clock on every read** (no scheduler), `raidContribution` (ticked strength sets with reps ≥ 1 on raid days, entry's own local date; 0 kg adds 0; cardio never; sets held for **Looks right** skipped via `held` from `buildMemberStats`), `countedKg` (cap = target × capPct), `validateRaid` (1–31 days, ≤ 90 days ahead, one live, ≤ 3 scheduled, no overlap; drafts hold no slot), `lockedChanges` (live: start/filter/cap/lateJoiners/sticker locked, target ≥ progress; final = read-only), `suggestTarget`, `pickRaidCard` (live, else finished for 3 days / cancelled for 1, else next scheduled).
- Counting runs inside `refreshSquadStats` (`lib/raid-refresh.ts` `refreshRaids`), so every gym write path (app, MCP, merge, jump confirm, backfill) updates it. It recomputes only while `start ≤ now < end + 12 h`; after that contributions are frozen. Totals are **summed from contributions on read**; `settleRaid` caches `totalKg` (history only) and sets `wonAt` once (conditional) and awards stickers. `safeRefresh` / `saveGymEntry` return `raidKg` → `GymSaveResult.raidKg` → toast "+x kg to raid".
- Items: `RAID#<id>/META` (`gsi1pk SQUADRAIDS#global`, `gsi1sk <startsAt>#<id>`), `RAID#<id>/CONTRIB#<sub>` (`rawKg`, `setCount`, `lastCountedAt`, writes conditional on increasing `statsVersion`), `USER#<sub>/RAIDSTICKER#<raidId>`. Ids `rd-<yyyyMMdd>-<6>`.
- API (Cognito): `GET /squad/raid` (card in one request; repairs the caller's sticker), `GET /squad/raids` (history, own kg only). Admin (`requireAdmin`): `GET /admin/raids`, `GET /admin/raids/suggest`, `POST /admin/raids`, `PUT /admin/raids/{id}` (`expectedUpdatedAt` → 409 `STALE`; rule breaks → 409 `RAID_RULE` with `fields`), `POST /admin/raids/{id}/cancel`, `DELETE /admin/raids/{id}` (draft/scheduled). Creating or editing a raid that starts now recounts every member (`recountMembers`). All raid routes are served by two functions that dispatch on `routeKey` (`handlers/squad-raids.ts`, `handlers/admin-raids.ts`); the logic stays one file per route. The Api stack is close to CloudFormation's 500-resource limit (current budget in the Layout table): prefer joining an existing function with `.also(...)`.
- Split bar (constitution VI 2.8.0, list added in 2.9.0 by feature 023): `card.split` = `{ segments, othersKg }` (null when "Show contributors" is off): one segment per visible contributor `{ userId, displayName, avatarUrl, kg (counted, after cap), sessions, isYou }`, ordered by counted kg, most first, ties by `firstCountedAt` (constitution VI 2.12.0; no rank numbers), built by `raidSplit` in `domain/raid.ts`; hidden or departed members merge into `othersKg` (grey, never named or tappable). UI in `components/raid-split-bar.tsx` (shades `--raid-1..3`, viewer outlined, avatars centred under segments, narrow runs → "+N" chip, tap → "Name · kg · N sessions"). % and "capped" are the viewer's own. Hidden members' volume counts in the total and they earn stickers. Total weight lifted is still never ranked. No MCP tool reads raids.
- Web: `RaidCard` first on `/squad` (`components/raid-card.tsx`; stamp fades in once per device, `sf:raidstamp:v1:<raidId>`, PR haptic best effort), `/squad/raids` (history + admin "Upcoming"), `/squad/raids/new` and `/squad/raids/[raidId]` (`RaidForm`, whole days in the squad timezone, live preview; `notFound()` unless admin), actions in `server/actions/raids.ts`, wording in `plain.ts` (`RAID_COPY`, `raid*`). Profile shows "Raid Cleared ×N" (`MemberProfile.raidsCleared`).
- Never log raid names, taglines, reasons, contributions, sets or weights.

## Reaction notifications (feature 022)

- Header: avatar links to the member's own profile (`GET /me` returns `userId`); a bell links to `/notifications` with the unread count from `GET /me` (`unreadNotifications`, computed only there, in parallel with the profile read; other `MeResponse` handlers send 0).
- Items on the **owner's** partition: `NOTIF#<eventId>#<reactorSub>` (`types` string set, `firstAt`, `latestAt`, `ttl` = latest + 30 days), one per (item, reactor); marker `NOTIFSEEN` (`seenAt`, only moves forward). One `begins_with(sk, "NOTIF")` query reads both. `deleteFeed` also removes `NOTIF#<eventId>#`.
- Written by `safeNotify` (`lib/notifications.ts`) after every reaction toggle in `lib/reaction.ts` (best effort, never fails the reaction). Pure rules in `packages/shared/src/domain/notifications.ts` (`unreadCount`, `pickNotifications` newest 50, `groupReactors`).
- API (Cognito): `GET /me/notifications` (described on read from the feed item; missing items dropped), `PUT /me/notifications/seen` `{ upTo }` (served by the `me-get` function, which dispatches on `routeKey` and now has table write), `GET /squad/feed/{id}/reactions` (who reacted; served by `squad-feed-get`). No new functions.
- Hidden members are never named to anyone else: `reactor: null` ("Someone") in notifications, only `others` in who-reacted. Responses use `SquadMemberSchema` only.
- Web: `/notifications` (`NotificationList` marks read on mount via `markNotificationsSeen`, then `refresh()`); who-reacted is `ReactorsSheet` (lazy `BottomSheet`) opened from `Reactions` (people button, or the counts on your own items). Workout-day rows link to `/squad/<owner>#day-<date>` (profile day cards carry that id). Wording in `plain.ts` (`NOTIFY_COPY`, `notificationLine`, `REACTIONS`).
- No backfill: reactions before deploy create no notifications. Never log names, reactions or notification contents.

## Squad on Workouts (feature 023)

- `SquadStrip` (`components/squad-strip.tsx`) under `DayStrip` on both Workouts tabs, **today only**: visible members (you first, then training now, trained today latest first, not yet by name; 6 avatars + "+N" → `/squad/today#member-<id>`), "N of M trained today" → `/squad`, the training-now line, the one-time prompt, and the live raid's pace ("6.5 / 120 t", "Today x / y t · N days left" or "Today's share done") → `/squad#raid`. The first pulse is server-rendered with the page (failure hides the strip); the client adopts the new prop after every save's `router.refresh()`, polls `loadSquadPulse()` every 60 s while visible, and shows "+x kg" from the gym save's `raidKg` (`lib/saved-event.ts`). Wording in `plain.ts` (`PULSE_COPY`, `trainedTodayLine`, `trainingNowLine`, `raidTodayLine`, `stillToContributeLine`, `contributorLine`).
- `GET /squad/pulse` (Cognito) is served by the `squad-raids` function (`handlers/squad-pulse-get.ts`, dispatched in `squad-raids.ts`; same integration as `/squad/raids`). No cache. Strict `SquadPulseSchema`: members in strip order with `trainedToday`/`trainingNow`, `you.askTrainingNow`, live raid only. **Save times only order the strip and are never returned** (constitution VI 2.9.0).
- Derived on write by `refreshSquadStats` (pure in `buildMemberStats` / `latestQualifyingSave`, needs `timezone`): `SQUADSTATS.lastWorkoutDate` (trained today = equals the member's local today) and `lastDone = { at, date }`. A qualifying save = a ticked strength set's `doneAt`, or a cardio/activity entry's `createdAt`, whose time falls on the entry's own local date (backfills never count). Training now = `showTrainingNow` ∧ `lastDone.date` is today ∧ < `TRAINING_NOW_MINUTES` (45, `domain/squad-pulse.ts`). Old stats read as not trained until the next rebuild.
- Sets carry server-set `doneAt` (`stampDoneAt` in `domain/gym.ts`, used by `saveGymEntry`): kept while ticked, stamped when newly ticked (by index), dropped when unticked; never accepted from clients.
- Profile `showTrainingNow` (default **off**, Settings → Squad "Show squad when I'm training") and `trainingPromptAnswered`; both optional in `PUT /me/squad` (absent = unchanged). The prompt shows when you trained today, the setting is off and you never answered (`answerTrainingPrompt`).
- Raid: contributions store `dayKg` (raw kg per raid day); `raidToday` / `raidDayTarget` (`domain/raid.ts`) give today's counted kg (cap applied from the end) and today's share = (target − counted before today) ÷ raid days left including today, squad timezone. The `/squad` card lists contributors in the bar's order (most counted kg first, no rank numbers or per-member share), each with kg and kg today, an unnamed "Others" row, and `stillToContribute` (count of visible eligible members with no counted set; never names). `RaidSplitBar` takes `{ split, totalKg, targetKg, pct, pace, compact }`, segments ≥ 4 px.
- Gym volume (`gymTotals`) counts **ticked sets only** (minutes and calories too since feature 025). `pnpm admin gym volume-backfill` rewrites stored `volumeKg`, `minutes` and `calories` (conditional on `updatedAt`, safe to re-run).
- Rollout: deploy, `pnpm admin squad backfill` (stats fields, raid `dayKg`), `pnpm admin gym volume-backfill`. Never log saves, times, sets, weights or names.

## Streak in workout days (feature 024)

- `streakFigures` (`domain/squad.ts`) returns `{ currentDays, bestDays, weekDays, target, atRisk, endedAtDays? }` (`StreakSchema`): every workout day in an unbroken run of weeks that met their stored target, plus this week's days (the current week never breaks it before Sunday ends). Derived on read from `SQUADSTATS.weeks`, so no new data or backfill; `longestStreak` gives the Hall of Fame record in days.
- `atRisk` = days left this week (today included) ≤ days still needed; `endedAtDays` = last week broke it and nothing is logged this week yet.
- Served as `streak` on `GET /workouts/summary` (`DayNav` pill: "9-day streak · 2 of 4 this week", copper "2 more by Sunday", "Streak ended at 8 days"), `GET /squad/members/{id}`, `GET /squad/pulse` (`you.streak`) and MCP `get_full_context`. Gym save returns `streakDays`. Feed `streak_week` events stay week-based.

## Workouts visual refresh

- Borderless Workouts screen: tokens `bg-surface-1` (raised: darker than the page in light mode, lighter in dark), `bg-press` (the spec's surface-2: hover/press), `divide-hairline` (only between exercise rows), `shadow-soft` (expanded coach card; `none` in dark), `.fade-right` for sideways scrollers, `bg-raid-others-1..3` (other members on the strip's raid bar; you are `accent-fill`). `text-accent` is the spec's `--accent-ink` (#8A5A00 light, #F5B82E dark); `accent-fill` (#F5B82E) is only for fills, underlines, dots and rings.
- Edges line up: header and body share `max-w-2xl px-4`; edge icon buttons use negative margins so their glyph (not their 44 px box) sits on the content edge.
- Gym tab order: DayNav (compact streak pill; hidden only when the API sends no streak) → DayStrip → SquadStrip → PulseBar row → `GymScreen` (Gym | Activities tabs passed in as `tabs`, today's stats, Repeat icon, Share icon) → muscle map (hidden until a set is logged, then a chip row with an expand chevron; choice kept per day at `sf:musclemap:v1:<date>`) → sticky slim search + underline muscle tabs → list (logged first). No Recent row (dropped by the spec).
- "Repeat last session" is a circular-arrow icon left of Share, shown only on today with no logs; it opens a confirm sheet (exercise list + **Add**). Session choice is browser-only (`lib/gym-repeat.ts` `pickRepeatSession`, from each exercise's `last`). Add writes unticked **drafts** (`saveDraft`), so nothing reaches the server, the raid or boards until a set is ticked and saved.
- `PulseRaid.pace` (0–1, `raidPace`) draws the pace tick on the strip's raid bar.

## Unticked sets (feature 025)

- An unticked gym set (`completed: false`) is a **draft set** and counts toward nothing: `gymTotals` gives minutes, calories and volume from ticked sets only, and the muscle map, PRs, workout days, streaks, raid, boards and feed were already ticked-only. Day totals and the food ledger's burned read the stored figures.
- Drawer rows carry `touched` (`DrawerRow`, `gym-drawer.ts`): rows filled in by the app (last session, defaults, Repeat) are `false` and are never saved unless ticked or edited. Rows from a saved entry, added rows and old on-device drafts (no flag) count as the member's own. `pendingCount` / `resolveDrawer(state, "done" | "draft" | "discard")` are the only rules.
- Leaving the drawer (any close path, via `BottomSheet`'s `onBeforeClose`, or Save) with edited, unticked rows opens the "N sets not ticked" sheet: **Mark done**, **Keep as draft**, **Discard**. No rows left → the entry is removed. A locked day shows ticked sets only.
- Gym list: draft sets on an editable day show amber "N not ticked" (`text-warning`) instead of the done summary. `GymView.earlierDrafts` (today's view only, from `draftSetsByDay` over the 2 earlier editable days) drives the once-per-device "Yesterday: 3 sets not ticked · Review" line (`lib/draft-review.ts`, `sf:draftreview:v1:<username>:<date>`). Wording in `plain.ts` (`UNTICKED_COPY`, `untickedTitle`, `notTickedLabel`, `draftReviewLine`).
- Rollout: deploy, `pnpm admin gym volume-backfill` (AI-adjusted entries keep their minutes/calories), then `pnpm admin squad backfill`.

## Weekly squad league (feature 026)

- `/squad` order: prompts/hidden notice → `LeagueBoard` (`#league`) → `RivalCard` → `RaidCard` → feed (latest 5) → your own `BodyweightSquadCard` (only you see it) → `TitleRace` (+ "All-time records" → `/squad/records`). Past weeks: `/squad/league` (`?week=<Monday>`). The same weight card is also on your own profile (`/squad/<you>`), and `/squad/weight` shows **Me | Squad** only to members who share their trend.
- Scoring is pure in `packages/shared/src/domain/league.ts`: `scoreWeek(facts)` (+10 workout day, +25 target on the day reached, +5 × ≤2 extra days, +15 PR ≤3/day ≤6/week, +5 steps day ≥8,000, +5 protein-target day, +10 streak bonus when the streak was ≥14 days at week start, awarded with the first workout day), `weekFactsFor`, `rankLeague` (competition rank, ties by earlier `reachedAt`, 0 points = not started, movement = rank from `pointsBefore(facts, squad today)` − rank now), `rivalPath` (fewest actions left this week; PRs only on trained days), `titleStandings` (hidden with < 2 qualifiers). Points never come from kg, volume, calories or body weight (constitution VI 2.10.0).
- League PRs = feature 019 PR days with `PrDay.sessionsBefore ≥ 3` (stats without it earn none until `pnpm admin squad backfill`). Steps points only while `stepsShared`; protein points only while nutrition sharing isn't `off` and targets are confirmed.
- Storage (`lib/league-repo.ts`): `USER#<sub>/LEAGUE#<ws>` (`facts`, `points`, `reachedAt`, `closed`; `gsi1pk = LEAGUE#global#<ws>`), `LEAGUE#global/WEEK#<ws>` (frozen ranks + `championId`), `LEAGUE#global/TITLES#<YYYY-MM>`. Weeks are member-local entry dates; the close is Monday 00:00 in the squad timezone.
- `refreshLeague` (`lib/league.ts`) rebuilds the weeks touching today−2…today (and `GET /squad/league` rebuilds the caller's own week first); it runs from `safeRefresh` (returns `league` → `GymSaveResult.league` → toast), `safeRefreshProtein` and `safeRefreshSteps`. The first post-close write stores `closed`; `ensureWeekFrozen` (from `GET /squad/league` and `GET /me`) writes the week record and the champion card; `ensureTitlesAwarded` awards last month's titles (from 2026-12 on). No scheduler.
- API: `GET /squad/league` (live; `?week=`, `?history=1`) replaced `GET /squad/boards` on the same slot (Api stack still ≤ 500). `GET /me` carries `league` badges (crown + titles; `LeagueBadgesProvider` in the app layout, `Avatar userId=` draws the lucide Crown). `GET /squad/members/{id}` adds `crowns`, `titles`; `GET /squad/pulse` adds `league` (strip line "#2 this week · 12 behind Amit").
- Feed: every workout day in the edit window is a listed `day#<date>` session card (`squad.listDay`); posting only adds the photo. No new PR cards; the feed skips `kind: "pr"`. League cards: `lgpass#<squadDate>` (one per member per day, both members visible), `lgchamp#<ws>`, `title#<month>#<id>`; `refreshSquadStats` keeps these prefixes.
- Wording in `plain.ts` (`LEAGUE_COPY`, `TITLE_NAME`, `gapLine`, `rivalPathLine`, `stripLeagueLine`, `leagueToast`, `sessionCardLine`).
- Rollout: deploy, `pnpm admin squad backfill` (sessionsBefore), `pnpm admin squad migrate-sessions` (PR reactions → session cards), `pnpm admin squad league-backfill`. Never log points, ranks, names or breakdowns.

## Squad programs (feature 027)

- A program is an admin-published, time-boxed squad plan (e.g. "30-Day Lean Cut") that members join with one private goal (`lose` kg 0.5–10, `protein`, `habit`). Members log nothing extra: a day **counts** when the program's checks pass on their existing logs (Lean Cut: ≥ 2 distinct meals, pending photos included, plus moved = a workout day or the member's step goal). Calories are never an input. The plan text is suggestions only; diverging is never flagged.
- Rules are pure in `packages/shared/src/domain/program.ts`: `programStatus` (draft/upcoming/live/settling (2 days after the end, the edit window)/ended/cancelled) is derived from the **squad-timezone** date on every read (no scheduler); join until day 7 (`joinUntil`); `clearTarget` = `ceil(clearDays × windowDays ÷ lengthDays)`; `dayResult`/`openChecks`, `mergeCounted`, `milestoneChanges` (d7, d14, cleared; kept forever), `validateProgram`/`lockedProgramChanges` (admin rules), `canJoin` (one live/upcoming program at a time), weekly summaries (`weekSummary`, `programHint`: quick loss > 1 kg/week, two weeks of dipping lifts), `programGoalProgress`.
- Items (`lib/program-repo.ts`): `PROGRAM#<id>/META` (`gsi1pk SQUADPROGRAMS#<squad>`, `gsi1sk <startDate>#<id>`), membership `USER#<sub>/PROGRAM#<id>` (goal, `joinedAt`, `joinDate`, `counted[]`, milestones, `clearedAt`, `leftAt`, version-conditional; `gsi1pk PROGRAMMEMBERS#<id>` only while joined). Ids `pg-<yyyyMMdd>-<6>`.
- Counting on write: `safeRefreshProgram` (`lib/program.ts`) runs next to `safeRefreshLeague` in `safeRefresh` (gym/activity; returns `program` → `GymSaveResult.program` → toast "Day N counts"), and from `safeRefreshProtein` (food, targets) and `safeRefreshSteps`. It rebuilds the edit window's days from logs; never throws.
- API (Cognito): `GET /squad/program?id=` (card: `program`, `squad` counts + visible rows, `you`), `PUT /me/program` (`join` | `goal` | `leave`; a protein goal needs a confirmed target, given inline or via `useSuggestedTargets`, applied through `setTargets`), admin `GET|POST /admin/programs`, `PUT /admin/programs/{id}` (`edit`/`publish`/`cancel`/`delete`, `expectedUpdatedAt` → 409 `STALE`, rule breaks → 409 `PROGRAM_RULE` with `fields`). Served by the existing `squad-raids` and `admin-raids` functions (dispatch on `routeKey`).- Also: `GET /squad/pulse` `program` (strip line → `/squad#program`), `GET /squad/members/{id}` `program` + `programsCleared`, MCP `get_full_context` `program` (own membership only, with goal).
- Feed moments `prog#<id>#joined|d7|d14|cleared` (kinds `program_joined|program_milestone|program_cleared`) only for members visible on the leaderboard; the feed drops them for hidden authors at read time; `refreshSquadStats` keeps the `prog#` prefix.
- Privacy (constitution VI 2.11.0): others see only that a visible member joined, their counted days, today counted yes/no and cleared. Hidden members are only in unnamed counts. Goals, weights, food and calories are never shown to others; the finale share card's weight change is opt-in (off by default).
- Web: `ProgramCard` on `/squad` after `RivalCard` (`#program`), page `/squad/programs/[programId]` (how it works, plan sections as plain text, week focus, calendar, weekly summaries, stickers, finale + share image via `drawProgramFinale` in `share-render.ts`), `SquadStrip` program line, profile line and "Program Cleared ×N", admin tab **Programs** in `/settings/admin?tab=programs` (`AdminPrograms`, Lean Cut template in `lib/program-templates.ts`). Wording in `plain.ts` (`PROGRAM_COPY`, `FINALE_COPY`, `checksLine`, `progressLine`, `todayOpenLine`, `pulseProgramLine`, `programMomentLine`, …): never "missed", "failed" or "broken".
- Programs earn no league points. Never log goals, weights, counted days, names or program text.

## Clear weight entry (feature 029)

- Rule for members: type the number written on the equipment. Every strength **set** has `equipment` (`dumbbell|barbell|cable|machine|bodyweight`) and `oneArm` (Dumbbell/Cable only). Absent equipment = an old set nobody has classified; `"unknown"` = the member skipped; in a PUT, omitted = the exercise default and `null` = stay unclassified.
- `packages/shared/src/domain/equipment.ts` is the only place for these rules. **Volume is always `setVolumeTenths`** (dumbbell both arms ×2, dumbbell/cable one arm ×2 for both arms, else kg × reps); never write `reps × weightKg`. The unmerged public-stats branches (`027-public-portfolio-stats`, `028-public-stats-rolling-window`) still do and must switch when merged. Calories stay 15 per ticked set.
- Lifts, PRs, "lifts improved", estimates and the jump hold are per `liftKey` (`<exerciseId>@<equipment>[@1]`, stats flag `liftRules`); unknown/absent is never compared; a new combination is a baseline and needs its own 3 sessions for league points. Read lifts through `mainLiftKey` / `bigLift` / `liftList` / `liftsOfExercise` (`squad.ts`); Big 3, clubs and PR jump use barbell (pull-ups bodyweight). `GymExerciseView.bests` is keyed by variant.
- Library: 49 built-ins with `equipment { options, default, ask }` and `aliases` (search and name matching include them). Merged ids are in `MERGED_EXERCISES` (never reuse them; saves to them land on the target). "Barbell Row" is now "Bent-Over Row" (same id).
- Past logs: where `ask`, the set sheet asks once per exercise; the answer goes through `PUT …/{exerciseId}/confirm` with `{ pastLogs }` (`lib/past-logs.ts`; no new route). Rewrites of history keep `updatedAt`, `doneAt` and `jumpConfirmedAt`.
- Operator: `pnpm admin gym equipment-migrate [--apply]` (preview by default, safe to re-run; `lib/equipment-migrate.ts`). Rollout: web first, API right after (ideally just after the Monday league close), then the migration at once. Do **not** re-run `squad league-backfill`.

## Squad and logging UI refresh

- Phones get a fixed bottom tab bar (`BottomNav` in `components/nav-links.tsx`); the header tabs show from `sm` up. The app layout pads the bottom for it, and the `Toast` sits above it. Bottom sheets are `<dialog>`s, so they cover it.
- `/squad` order: prompts/hidden notice → `SquadToday` (who trained today, from `GET /squad/pulse`; no new route) → `LeagueBoard` with points bars and the `RivalCard` inside it (`embedded`) → `ProgramCard` → `RaidCard` → feed → weight card → `TitleRace`. The page `<h1>` is screen-reader only.
- The full raid card draws a barbell (`Barbell`, `RaidBarbell` in `raid-split-bar.tsx`): plates in the split's order (most kg first), about one per 14 px. The same split rules apply, and the Workouts strip keeps the thin `compact` bar.
- Feed session cards lead with their first PR; every PR is still listed when the card opens.
- Gym list: a "Today" tab (`GymTab` in `muscle-pills.tsx`) lists the day's logged and drafted exercises, and the list opens on it once anything is logged. The set sheet has an "Add set" button under the rows.
- Food: "Add food" and "Add photo" open in a `BottomSheet` (`inSheet` on both panels); empty meals are one line.

## Fasting tracker

- Opt-in (Settings → Fasting, `#fasting`; link under the Food day): plans `14:10 | 16:8 | 18:6`, optional usual window time, "Show squad I'm fasting today". Profile `fastingEnabled`, `fastingPlan`, `fastingWindowOpensAt`, `showFastingToSquad`, `fastingNoteSeen` (safety note shown once, set when turned on); `OwnProfile.fasting`.
- **No new routes**: settings and manual overrides are variants on `PUT /me/targets` (`{ fasting }`, `{ fast: "start", at? }` (at ≤ 24 h back), `{ fast: "end" }`; 409 `FASTING_OFF`). The card's state is `FoodDayView.fasting` (today only, null when off), so every food write's response updates it.
- Fasts are **derived on read** (`packages/shared/src/domain/fasting.ts`, `walkFasts` / `buildFastingView`; loader `lib/fasting.ts`) from meal log times (`createdAt`, only for entries logged on their own local date) over today − 8 … today plus manual events `USER#<sub>/FASTEV#<setAt>` (`kind`, `at`, `setAt`, `ttl` 30 days). A meal ends a fast that ran ≥ 8 h and opens the window; a closer meal moves the start; when the window closes the fast starts at the last meal in it; an edited start overrides meals logged between it and the edit. Water/black coffee/plain tea (exact names, only at ≤ 20 kcal) and entries < 10 kcal never end a fast; a pending photo always does. No start, or one ≥ 24 h old → "Start time?". The card stops counting at 20 h.
- Window hit = a fast reaching the plan ended that day. There is no Monday recap surface: the card shows "Last week: fasting window hit x/7 days" on Mondays and the sheet shows the last 7 days. Protein tip (≈ ¼ of the target) when the plan is reached; 3 logged days under half the target (`lowIntake`) replace it with "eat to target". MCP `get_full_context` has `fasting` (own only, no write tool).
- Squad: `PulseMember.fastingToday` (plan reached today) only with both switches on; members without them are never read (constitution VI 2.13.0). Fasting never earns points, streaks, titles or feed items and never appears on share images. Never log times, plans or entries.
