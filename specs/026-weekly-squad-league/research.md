# Research: Weekly Squad League

## R1. Points: stored week facts, events derived

- **Decision**: Each member has one item per league week, `USER#<sub>/LEAGUE#<weekStart>`, holding the week's **facts** (workout dates, eligible PRs per date, steps-days, protein-days, streak at week start, target). The point events are derived from the facts by one pure function, `scoreWeek` (`packages/shared/src/domain/league.ts`). That function is used for the total, the breakdown and the rival path. The item also stores `points` and `reachedAt`, so the board needs one query, not a recompute.
- **Rationale**: the source spec's `points_event` asks that totals are always recomputable from events and easy to break down. Deriving events from a few facts gives that with one item per member per week instead of N event items, and caps are applied in one place.
- **Alternatives**: one `POINTS#` item per event (more writes, the caps need a read-modify cycle anyway). Computing everything on read from entries, food and activity of every member (7 queries × members on every Squad view, and no exact freeze).

## R2. When points are recomputed

- **Decision**: `refreshLeague(userId, deps)` (`services/api/src/lib/league.ts`) rebuilds the member's item(s) for the weeks touching today − 2 … today (member-local), which is at most 2 weeks. It runs after the existing refresh points: `safeRefresh` (gym, activity entries, jump confirm, merge, `PUT /me/squad`), `safeRefreshProtein` (food, targets, profile, MCP food) and `safeRefreshSteps` (health sync, `PUT /me/steps`). The wrapper `safeRefreshLeague` never throws.
- Steps synced for days older than today − 2 do not change league points (document; same window as every other edit).
- **Rationale**: the same hooks already keep the feed and raid true, and the MCP agent goes through them, so FR-007 holds for every write path.

## R3. Freeze without a scheduler

- **Decision**: the week closes at Monday 00:00 squad time (`SQUAD#global/SETTINGS.timezone`). Two parts:
  1. **Exact values at close**: when `refreshLeague` writes a week item for a week that has already closed and the item has no `closed` field yet, it first copies the stored `{ points, reachedAt }` into `closed`. The first post-close edit therefore preserves the value at close, and later edits only change `points` (shown in the breakdown).
  2. **Week record**: `ensureWeekFrozen(deps)` runs from `GET /squad/league` and `GET /me`. If `LEAGUE#global/WEEK#<lastWeekStart>` is missing, it queries that week's items (GSI) and ranks `closed ?? current` values of members visible now. It writes the record with `attribute_not_exists`, plus the champion feed item.
- **Rationale**: the raid already derives status from the clock with no scheduler (feature 021). Adding EventBridge would mean a new function and stack resources the Api stack can't spare.
- **Alternatives**: an EventBridge cron Lambda (resources plus a new function). Freezing only on read (a Monday edit to Sunday before anyone reads would leak into the frozen ranks).

## R4. Movement (▲/▼) without a 00:00 job

- **Decision** (revised 2026-12-05): the rank at 00:00 today comes from each member's facts dated before today (`pointsBefore(facts, squad today)`), compared with the live ranks. On the first day of a week there is no earlier rank, so movement is `null` ("—" in the UI). A stored per-day snapshot was dropped: items first written today (e.g. by the backfill) had a 0 baseline, so nobody showed movement.
- **Rationale**: no scheduled write, and the answer doesn't depend on when an item was first written.

## R5. Ties and "reached first"

- **Decision**: `reachedAt` = the time the member's total last changed. Ranking uses competition ranking on points (`rankRows`), and display order within a tie is the earlier `reachedAt`. Champion ties use the same rule.

## R6. PR eligibility

- **Decision**: the PR comes from feature 019 (`prDays` in `SQUADSTATS`, which already applies the jump hold), plus the league-only rule from the clarification: the exercise has ≥ 3 earlier sessions. `walkLift` adds `sessionsBefore` to each `PrDay` (count of earlier dates with a working set). Stats without it count no league PRs until the next rebuild (`pnpm admin squad backfill`). One PR = one exercise-day (at most one per exercise per day, as today). Caps: 3 per day, 6 per week; when more qualify, exercises are taken in id order (deterministic).

## R7. Joining and the streak bonus

- **Decision**: the streak bonus (+10) is awarded with the member's **first workout day** of the week, not at Monday 00:00, so nobody appears in the league without doing anything this week. The streak at week start = `streakFigures(weeks before ws, ws, target).currentDays` ≥ 14. Steps and protein points count whenever earned (they come from a write too).

## R8. Privacy gates on points

- Steps-day points only while `stepsShared(profile)`. Protein points only while `sharedLevel(profile) !== "off"` and targets are confirmed with a protein target. These are the existing gates, evaluated at refresh time; a sharing change triggers a refresh (`PUT /me/squad`, `/me/steps`, `/me/targets` already call the hooks).
- Hidden members: their item exists (they see their own points) but every list another member sees drops them. Frozen weeks only rank members visible at close.
- Responses use `SquadMemberSchema` for people; breakdowns carry counts and points only.

## R9. Routes: none added

- **Decision**: the Api stack is at 486/500. `GET /squad/boards` (feature 013) is **replaced** by `GET /squad/league` on the same function slot (renamed handler `squad-league-get.ts`, now `write: true` for the lazy freeze and title award). Modes: default = live week + rival + title race + champion; `?week=<YYYY-MM-DD>` = a closed week; `?history=1` = past weeks list. Breakdowns for every listed member come inline (small), so a tap needs no request. Pulse gains `league`. Hall of Fame stays (`GET /squad/hall-of-fame`, the "Records" view).
- Net resources: 0.

## R10. Titles

- **Decision**: titles are computed from the league week items whose dates fall in the month (facts carry dates), plus `SQUADSTATS` for Iron Streak and Biggest Leap, plus `WEEK#` records for League Champ. Values:
  - Most Consistent = workout days in the month
  - Iron Streak = current streak (days) at month end (live: now)
  - PR Machine = eligible PRs (uncapped count) in the month
  - Biggest Leap = best % e1RM jump this month vs before, on any lift (`monthBests`)
  - Step Lord = steps-days ≥ 8,000 (shared only)
  - Protein Pro = protein-target days (shared and confirmed only)
  - League Champ = crowns in weeks whose Sunday is in the month
- A title shows when ≥ 2 visible members have a value > 0. Ties go to whoever reached it first (approximated by the earlier date the value was reached: for counts, the date of the decisive day; we use name order as the final fallback).
- **Award**: lazily, like the freeze: `ensureTitlesAwarded(deps)` writes `LEAGUE#global/TITLES#<prevMonth>` (conditional) and one feed item per title (`title#<month>#<id>`) on the 1st or later. Weeks before the feature have no items, so December 2026 titles use only what the league recorded since rollout. The backfill seeds the current week only (spec rollout).

## R11. Crown and title chips across the app

- **Decision**: `GET /me` gains `league: { championId, titles: { userId, titles[] }[] }` (only members visible to the caller). The app layout puts it in a client context (`LeagueBadgesProvider`). `Avatar` takes an optional `userId` and draws a small crown (lucide `Crown`, accent) when that member is the champion. Title chips show on profiles and league rows, not on every avatar (too small).
- The theme bans emoji as icons, so the UI uses the lucide `Crown` icon where the source spec shows 👑. Copy such as the toast uses the icon too.

## R12. Feed: one card per session

- **Decision**: every workout day becomes a listed `day#<date>` feed item (kind `workout_day`). Its card already computes the label, exercise count and built-in PRs on read (`feedWorkout`, feature 016). `refreshSquadStats` lists the day item for workout days in the edit window (creating it if absent, or setting `gsi1pk` on an unlisted reaction target). "Post to squad feed" now only adds the photo and `postedAt`; unposting removes those and keeps the card listed.
- New PR feed items are no longer created, and the feed read skips `kind: "pr"`. `pnpm admin squad migrate-sessions` moves reactions from old `pr#…` items to that day's session item (creating it), then deletes the PR items. Safe to re-run.
- League cards: `lgpass#<squadDate>` (on the mover, at most one per day; payload `{ passedId, rank }`; the passed member must be visible), `lgchamp#<weekStart>` (on the champion), `title#<month>#<titleId>`. `refreshSquadStats` keeps these prefixes (it doesn't derive them).
- Feed read: a `lgpass` card is dropped when either member is hidden from the viewer, and its "passed" member is resolved with `SquadMemberSchema`.

## R13. Rival path

- **Decision**: `rivalPath(facts, target, todayIndex, gap)` (pure) enumerates the counts of actions still available (workout days on days not yet trained from today on, PRs within the remaining daily/weekly caps, steps/protein days still open, only if the member can earn them). It looks for the fewest actions whose points (including the target bonus and extra-day points a workout triggers) are ≥ gap + 1, using the priority order workouts → PRs → steps → protein. Passing requires more points than the rival; equal points share a rank. The search space is tiny (≤ 7 days × 4 kinds).
- With the viewer at #1, the card shows the closest member behind and the lead.

## R14. Bodyweight on Squad

- (Revised 2026-12-05) `BodyweightSquadCard` stays on `/squad` under the feed, owner-only. The own profile also (`/squad/[memberId]` when `isYou`) renders `BodyweightCard` (owner-only data from `GET /me/weight`). On `/squad/weight`, the **Me | Squad** segment shows only when the viewer shares their trend; `?view=squad` without sharing falls back to Me.
