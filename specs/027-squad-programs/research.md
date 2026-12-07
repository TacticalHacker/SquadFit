# Research: Squad Programs (027)

## R1. Status from the clock (raid precedent)

- **Decision**: `programStatus(program, now, squadTz)` →
  - `draft` until published
  - `cancelled` once cancelled
  - otherwise `upcoming` / `live` / `settling` / `ended`, from the squad-timezone date. Live = S ≤ today ≤ S+L−1. Settling = until S+L+1 (member edits on the last 2 days still count). Ended after that.
- **Rationale**: raids prove the pattern; no scheduler, no state machine to repair.
- **Alternatives**: an EventBridge schedule to flip states (rejected: new resources at 486/500, and drift if it fails).

## R2. Where counting runs: on write, through the existing hooks

- **Decision**: `safeRefreshProgram(userId, deps)` is called next to every `safeRefreshLeague` call: in `safeRefresh` (gym, activity, merge, jump confirm), `safeRefreshProtein` (all food writes incl. MCP and photo estimates, targets, sharing) and `safeRefreshSteps` (activity sync, step goal).
  1. It finds the member's active membership: one query `USER#<sub>` begins_with `PROGRAM#`, newest first, then the one not left whose program is live or settling.
  2. It reads food, workouts and activity for the dates in **[today−2, today] ∩ window**.
  3. It computes `dayResult` per date, merges into `counted`, applies milestone and cleared changes, and writes the item conditionally on `version` (one retry, as with `SQUADSTATS`).
  4. It never throws and logs only the error name.
- **Rationale**: the squad card needs "counted" for every member, and computing that on read would cost 3 range reads per member per view. Every input already has a write hook (league uses the same three). Weigh-ins don't affect counting, so weight writes need no hook.
- **Alternatives**: compute on read (rejected: N×3 reads per Squad view). A separate stream processor (rejected: new resources).

## R3. Counted days storage

- **Decision**: the membership item stores `counted: string[]` (sorted member-local dates). A refresh replaces only dates in the edit window. Dates outside the window are history and never change.
  - **Join** while live and **rejoin** run a full recompute over `[joinDate, min(today, end)]`: at most 60 days, so 3 range reads, once.
  - A **late joiner's** window starts at their join date, so there is no backfill before it.
- **Rationale**: a small item answers the card ("counted N", "today counted" = `counted` includes the member's local today), milestones and the calendar.
- **Alternatives**: one item per day (rejected: more writes and reads for no gain).

## R4. Clear target without rounding traps

- **Decision**: the program stores `clearDays` for the full length (Lean Cut 20 of 30). The admin form defaults it to `ceil(2/3 × L)` and allows `ceil(L/2) … L`. A member's target = `ceil(clearDays × windowDays / L)`: day 1 → 20; joining day 5 → ceil(20 × 26 / 30) = 18, which matches the spec example.
- **Rationale**: storing a percentage (67%) gives 21 of 30 after `ceil`; whole days avoid that.

## R5. Day checks

- **Decision**: `checks = { meals?: { min: 1–5 }, moved?: true, protein?: true, steps?: { min: 1,000–50,000 } }` (at least one). `dayResult(checks, facts)` returns which checks passed and whether the day counts. `facts` per date:
  - `mealsLogged`: count of distinct `meal` values among that day's food entries, pending photos included.
  - `workoutDay`: same rule as `squad.ts` workout day.
  - `steps`: number or null, read regardless of `shareSteps`, because it is the member's own data and only the boolean result is shared.
  - `stepGoal`: the member's own.
  - `protein`: that day's protein from `proteinByDay`.
  - `proteinTarget`: the confirmed target, else null.
- **Rationale**: this covers Lean Cut, Protein Month and 10k Steps December with no new code paths. Calories are not an input, so eating more can't earn a day (constitution V).
- **Note**: `moved` uses the step goal even when the member doesn't share steps. Others learn only "today counted", never steps.

## R6. Milestones, stickers, cleared and feed moments

- **Decision**: computed by `milestoneChanges(prev, counted, target, today)`.
  - `d7` and `d14` record the first date counted reached 7 or 14 (milestone `d14` is skipped when L < 14).
  - `clearedAt` is set the first time counted ≥ target.
  - Stickers = the recorded milestones on the membership item. They are **kept** even if edits drop the count later, the same as cleared (FR-020).
  - **Feed moments**: `prog#<id>#joined` on join, `#d7`, `#d14`, `#cleared`, for members visible on the leaderboard only.
  - A `d7` or `d14` moment whose condition stops being true before cleared is deleted with its reactions (FR-015); the sticker stays.
  - Leaving deletes all `prog#<id>#` moments.
  - `refreshSquadStats` adds `prog#` to the prefixes its feed diff leaves alone.
- **Alternatives**: separate sticker items like raids (rejected: the membership already holds per-program state).

## R7. Routes within the 500-resource limit

- **Decision**: there are 14 resources left, and each extra route on an existing integration costs 2 (Route + Permission). 5 routes = 10, leaving 496.
  - **Member** (dispatched in `squad-raids.ts`): `GET /squad/program` (card + page + own progress; `?id=` for a specific program, default = the current one) and `PUT /me/program` (join, change goal, leave: a discriminated body).
  - **Admin** (dispatched in `admin-raids.ts`): `GET /admin/programs`, `POST /admin/programs` (create draft), `PUT /admin/programs/{programId}` (discriminated `action`: `edit` | `publish` | `cancel` | `delete`).
  - The Workouts line rides on `GET /squad/pulse`. Profile data rides on `GET /squad/members/{id}`. The MCP context rides on the existing tool.
  - The stack test asserts the resource count is ≤ 500.
- **Alternatives**: REST-pure routes (rejected: 9 routes = 18 resources > 14 available). New functions (rejected: ~7 each). Splitting the stack now (deferred, recorded in the plan).

## R8. Own progress on read: open checks, weekly summary, goal progress, hints

- **Decision**: `GET /squad/program` computes these for the caller only, from their own data:
  - **Open checks** for today: the facts for today, then `openChecks`.
  - **Program weeks**: days 1–7, 8–14, and so on; a partial last week is included.
  - **`weekSummary`**: counted days within the member's window that week; lifts improved from `SQUADSTATS.lifts[*].improvedDays`; protein days when the goal is protein; weight change = 7-day average at that week's end minus the 7-day average at the previous week's end, each needing ≥ 1 weigh-in in its 7 days.
  - **`goalProgress`** (lose weight): baseline = 7-day average up to the join day, else the first weigh-in in the window. Progress = latest 7-day average − baseline.
  - **`programHint`** (≤ 1 per week):
    - `quick_loss` when the weekly weight change < −1.0 kg.
    - Else `recovery` when, over the last 14 days: ≥ 4 gym sessions, 0 lifts improved, and ≥ 2 sessions whose top set (by e1RM, ticked working sets) fell below the previous session of that exercise. `sessionTrend` reads gym entries from window start − 28 days so the previous session is known.
- **Rationale**: private figures for one member are cheap to derive on read and never stored, so they can't leak through lists.

## R9. Card read and privacy

- **Decision**: `GET /squad/program`:
  1. Queries gsi1 `PROGRAMMEMBERS#<id>` (memberships currently joined, in join order).
  2. Loads `profiles.listCommunity()`.
  3. Builds `members` from visible members only (`userId`, name, avatar, `counted`, `todayCounted` from each member's own local today, `cleared`) plus the counts `joined` and `showedUpToday`, which include hidden members.
  - Strict schema: never goal, weight, food or calories.
  - Hidden members are never named; a hidden caller still sees their own progress block.
- **Pulse**: `program` = `{ programId, name, day, length, countedDays, target, todayCounted, open }` for the caller only, or the upcoming name and start date if not joined; null otherwise.

## R10. Join, goal, leave

- **Decision**: `PUT /me/program` body:
  - `{ action: "join", programId, goal, targets?: { dailyCalorieTarget, dailyProteinTarget }, useSuggestedTargets?: boolean }`
  - `{ action: "goal", programId, goal }`
  - `{ action: "leave", programId }`

  Rules (`canJoin`):
  - The program is published and not cancelled.
  - Status is upcoming, or live with squad today ≤ S+6.
  - The member has no other membership (not left) in an upcoming, live or settling program (409 `IN_PROGRAM`).
  - `goal.type === "protein"` requires a confirmed protein target or `targets`/`useSuggestedTargets` in the same body. Those go through the existing `setTargets`, then `safeRefreshProtein`.

  Join writes the membership (`joinDate` = max(S, member today); a rejoin keeps the original `joinDate`), sets gsi1, posts `joined` (if visible) and runs a full recompute when live. Leave sets `leftAt`, removes gsi1 and deletes the moments. Join is idempotent; a goal change is allowed until ended.
- **Goal**: `{ type: "lose", kg: 0.5–10 step 0.5 } | { type: "protein" } | { type: "habit" }`.

## R11. Admin validation and locks

- **Decision**: `validateProgram(input, existing[], squadToday)` checks:
  - name 1–40
  - pitch ≤ 200
  - length 7–60
  - start ≥ squad today and ≤ squad today + 90
  - `clearDays` in range
  - checks non-empty
  - sections 1–8 of `{ title ≤ 60, body ≤ 2,000 }`
  - `weekFocus` ≤ ceil(L/7) items, each ≤ 80
  - suggested targets optional (kcal 1,000–5,000; protein 20–400)

  Publishing additionally requires no date overlap with another published, non-cancelled program (so at most one is live) and ≤ 3 upcoming. `lockedProgramChanges`: once live, start, length, checks and `clearDays` are locked; text and suggested targets stay editable; ended or cancelled programs are read-only. Delete only for draft or upcoming programs (upcoming: memberships are deleted too, and their `joined` moments). Edits use `expectedUpdatedAt` (409 `STALE`); rule breaks return 409 `PROGRAM_RULE` with `fields`, mirroring raids.

## R12. Foods

- **Decision**: add `sf-paneer-bhurji` (1 cup), `sf-palak-paneer` (1 cup), `sf-veg-kootu` ("Vegetable kootu / kurma", 1 cup) and `sf-cucumber-salad` ("Cucumber-carrot salad", 1 bowl), with rough macros. Rename the `sf-roti` display name to "Roti / chapati / chapathi" so both spellings match (entries snapshot names, so past days don't change). Update the count test from 40 to 44.

## R13. Share finale

- **Decision**: a `program` template in `share-render.ts` (reuses the Card styling): program name, "N days", "Cleared" or "Finished", and an optional "−x.x kg" line when the member turns on "Show my weight change" (default off). The figures come from `GET /squad/program` (own). The image is drawn in the browser only and never posted automatically.

## R14. Constitution amendment

- **Decision**: 2.10.0 → 2.11.0 (MINOR). Add to VI: *"A squad program (feature 027) may show signed-in members, for each member visible on the leaderboard who joined it: that they joined, their counted-day count, whether today counted, milestones reached and whether they cleared, in join order and never ranked or sorted by progress; hidden members appear only in unnamed counts. The counted yes/no and counts are derived from the member's food logs, workouts and steps whatever their nutrition and step sharing settings, and reveal no other food or step figure. A member's program goal, weight, weight change, food and calories are never shown to other members."*
