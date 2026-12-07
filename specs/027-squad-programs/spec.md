# Feature Specification: Squad Programs

**Feature Branch**: `027-squad-programs`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "Programs: joinable, time-boxed squad plans (e.g. '30-Day Lean Cut')." An admin publishes a program with a start date, a length, a pitch and guideline content (meal structure, a suggested weekly rotation, suggested calorie/protein ranges, a focus per week). Members discover it on Squad and Workouts, join before or shortly after the start, and pick one private goal. Members log **nothing extra**: progress comes from the food, workout, step and weight logs they already keep. Guidelines are suggestions; only showing up counts. Forgiving scoring (e.g. 20 of 30 days = cleared), low-stress wording, an automatic weekly summary, gentle private hints, a squad card, feed moments, stickers, a profile badge, a finale share card and AI coach awareness. Out of scope: grocery lists, meal-prep tracking, partner pairing, league points, any ranking by weight or calories, member-created programs.

> Origin: Nikhil and Roshan's "30-Day Lean Cut Blueprint" (two lunch+dinner meals, 1 carb + 1 protein/gravy + veg + optional side, 3 chicken / 2 paneer / 2 veg-legume days, ~2,000–2,100 kcal, 150–160 g protein, a focus for each week). They don't live together and want something any member can join, flexible and not stressful. The first program is that blueprint; the feature itself is generic.

## Context: what already exists

- **One squad**, with a squad time zone (default Asia/Kolkata) and members who may hide from the leaderboard. Hidden members are never named to others (raid precedent: they count in totals, appear only as an unnamed count).
- **Admins** (feature 015) have a Settings admin panel and already create raids (feature 021), whose status is derived from the clock on every read (no scheduler).
- **Food log** (003/005): five meals per day (Breakfast, Lunch, Dinner, Snacks, Pre-workout); pending photo entries count in no totals. Optional confirmed protein target (013). Built-in foods include rice, chicken curry, paneer curry, dal, sambar, idli, dosa, curd, omelette, boiled egg, rajma, chole, pasta, bread, protein shake.
- **Workout days** (010): gym strength with a ticked set, gym cardio, or any activity entry. **Steps** (012) with a personal step goal and a "Share my steps" switch. **Weigh-ins** (014) with a 7-day trend. **Lifts improved** (013) per session.
- **Edit window**: today and the 2 previous days, in the member's own time zone.
- **Stickers and badges**: raid stickers and "Raid Cleared ×N" on profiles (021); share cards drawn in the browser (016); feed items with 🔥💪👑 reactions (013).
- **AI coach** reads a member's own context through MCP `get_full_context` (007).

### Constitution check

- **V (server-authoritative)**: counted days, cleared status, hints and weekly summaries are computed on the server; the client only displays them. Days are member-local dates. The counting rule rewards *logging* and *moving*, never eating more (see worked examples).
- **VI (members-only visibility)**: this feature publishes new derived figures to other members (that someone joined a program, their counted-day count, whether today counted, milestones, cleared). This needs a **MINOR constitution amendment (2.11.0)** listing exactly those figures. Goal type, goal amount, weight, weight change, food and calories are never shown to others. Weight change appears only on the member's own share image, by their choice.
- **VII (simplicity)**: one program shape covers future programs (Protein Month, 10k Steps December) by choosing different day checks, not new code paths.

## Counting rules (normative)

**Program days.** A program has a start date *S* (a calendar date) and a length *L* days. Program day *n* is the calendar date *S + n − 1*, read as the member's own local date (like league weeks). The program is *live* while the squad-timezone date is within S … S+L−1.

**A member's window.** From their join day *J* = max(S, the date they joined) to S+L−1. Days before they joined never count and are never shown as missed.

**Day checks.** Each program chooses one or more checks when it is created; a day **counts** when *all* chosen checks pass for that member's local date:

| Check | Passes when |
|---|---|
| **Meals logged** (with *N*, default 2) | Food entries exist in at least *N* different meals that day. Pending photo entries count as logged (the member did log). |
| **Moved** | The day is a workout day **or** the member's synced steps reached their own step goal. |
| **Protein hit** | The member has a confirmed protein target and that day's protein ≥ the target. |
| **Steps** (with *X*) | Synced steps that day ≥ *X*. |

The Lean Cut program uses **Meals logged (2) + Moved**. Calories never decide a check, so eating more never earns a day.

**Clear target.** The program stores clear days *C* for its full length (Lean Cut: 20 of 30). A member's target = ceil(*C* × days in their window ÷ *L*). Joining on day 1 of 30 → 20 days; joining on day 5 → ceil(2/3 × 26) = 18 days.

**Cleared** is awarded the first time a member's counted days reach their target, and is kept even if a later edit (within the edit window) removes a counted day. A member who has not cleared by the end has "finished" the program, with no failure wording.

**Final.** Counting stops at the end of the program; because members can edit the last 2 days, results are final 2 days after the last program day; this settling period ends by the squad time zone, the same clock as the program's status. Until then the card says "Results settle on <date>".

### Worked examples (Lean Cut, 30 days, starts Mon 14 Dec)

1. Nikhil joins on 10 Dec. 15 Dec: lunch and dinner logged, push session with ticked sets → **counts** (Day 2). Calories don't matter.
2. 16 Dec: breakfast, lunch and dinner logged, no workout, 6,200 steps (goal 8,000) → **doesn't count** (no movement). The card says "Day 3: a walk or a session still makes it count" until midnight. No "missed" or "broken" wording afterwards.
3. 17 Dec: only lunch logged plus a gym session → doesn't count. On 18 Dec he adds yesterday's dinner (inside the edit window) → 17 Dec **now counts**.
4. Roshan joins on 18 Dec (day 5): window = 26 days, target 18. He eats chicken five days that week; nothing is flagged.
5. Nikhil reaches 20 counted days on 6 Jan → **Program Cleared** that day (sticker, feed moment). If he later deletes a 5 Jan meal, he stays cleared.
6. A member who logs every meal but never moves and never syncs steps has 0 counted days; the hint says "Days count when you log 2 meals and move (a session or your step goal)."

## Clarifications

### Session 2026-12-07

- Q: Same day rule for everyone in a program, or a rule per goal type? → A: Same rule for everyone in the program (Lean Cut: 2 meals logged + moved); the member's goal only shapes their private progress view, weekly summary and coach context.
- Q: Who can see a member's program progress (counted days, today counted, milestones)? → A: Every signed-in squad member (card avatars, profile line, feed moments), not only fellow joiners; hidden members stay unnamed counts.
- Q: What counts as "moved" for the Lean Cut? → A: A workout day or the member's own step goal reached (rest days with a walk still count).
- Q: What share of days clears a program? → A: 2/3 (20 of 30) as the admin form's default, adjustable per program within 1/2–1.
- Q: Can several programs run at once? → A: No. One live program squad-wide (up to 3 upcoming queued); a member is in at most one upcoming-or-live program at a time.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Discover and join a program (Priority: P1)

A member opens Squad (or Workouts) and sees an "Upcoming · 30-Day Lean Cut · starts Mon 14 Dec · Join" card. Tapping it opens the program page: the pitch, "How it works" (what counts as a day, the clear target), the guidelines (meal structure, suggested rotation, suggested ranges, the focus for each week) and who has joined. They tap **Join**, pick one private goal (lose weight with an amount in kg, hit protein, or build the habit) and are in. Nothing else to set up.

**Why this priority**: Without publishing and joining there is no feature; it is also the advertising moment the user asked for.

**Independent Test**: An admin creates and publishes a program; a member sees the card, joins with a goal, and the card switches to "You're in · starts in 7 days".

**Acceptance Scenarios**:

1. **Given** a published program starting in 7 days, **When** a member opens Squad, **Then** they see an Upcoming card with name, start date, length, number of members in and a Join action.
2. **Given** the join sheet, **When** the member picks "Lose weight" and 3 kg and confirms, **Then** they are in, and the goal is shown only to them.
3. **Given** a member picks "Hit protein" without a confirmed protein target, **When** they join, **Then** they are asked to confirm a protein target in the same sheet (prefilled with the program's suggestion if any) before the goal is saved.
4. **Given** today is day 5 of the program, **When** a member joins, **Then** their target is scaled to the days left and the page says "Join now: 18 of 26 days to clear".
5. **Given** the program started 8 days ago, **When** a member opens it, **Then** Join is not offered ("Joining closed · next time!") but they can still read the guidelines.
6. **Given** a member in a program, **When** they tap Leave and confirm, **Then** they are out, disappear from the squad card, and may rejoin while joining is open, with their counted days intact (they are derived from logs).
7. **Given** an admin in the admin panel, **When** they create a program (name, pitch, start date, length, day checks, clear days, guidelines, optional suggested targets) and publish it, **Then** it appears to members; while still a draft, nobody else sees it.

---

### User Story 2 - Progress with zero extra logging (Priority: P1)

Once the program is live, the member's card reads "Day 12 of 30 · 9 days counted · 11 to clear". Today shows what's left in plain words: "Log dinner and you're done" or "Today counts ✓". All of it comes from the food, workout and step logs they already keep. A calendar of their window shows counted days filled in, other past days blank (never red, never "missed").

**Why this priority**: This is the core loop and the user's main requirement: follow the plan without new logging.

**Independent Test**: With a member joined, log lunch and dinner and a gym session; the day shows as counted without any program-specific action.

**Acceptance Scenarios**:

1. **Given** a joined member on day 12 with 9 counted days, **When** they open Squad or Workouts, **Then** the card shows the day number, counted days and days still needed.
2. **Given** today has lunch logged but no second meal and no movement, **When** they view the card, **Then** it says what's left ("One more meal and a session or your step goal").
3. **Given** today's last missing check is satisfied by saving a gym set, **When** the save completes, **Then** the existing save toast adds "Day 12 counts".
4. **Given** the member edits a day inside the edit window so it now passes, **When** they reopen the card, **Then** that day counts.
5. **Given** the member missed the previous 3 days, **When** they log today, **Then** the wording is "Welcome back, Day 9 counts", with no streak or "missed" language anywhere.
6. **Given** the program's focus for week 2 is "Build consistency", **When** the member views the program page in week 2, **Then** that week's focus is shown as the banner.

---

### User Story 3 - Doing it together (Priority: P2)

On Squad, a live program's card shows "Day 12 of 30 · 14 in · 9 showed up today" with the avatars of visible members who joined, marking who has counted today. The feed gets light moments: "Roshan joined the Lean Cut", "Nikhil hit 7 days", "Roshan cleared the Lean Cut", which people react to with 🔥💪👑. Nobody is ranked.

**Why this priority**: The fun, social part that makes a program better than a private plan, but the program works without it.

**Independent Test**: Two members join; one counts today; the other sees "1 showed up today" with that avatar marked, and a "joined" feed card they can react to.

**Acceptance Scenarios**:

1. **Given** 14 members in (2 hidden), **When** any member views the card, **Then** it says "14 in", shows only visible members' avatars (in join order, never by progress), and never names hidden members.
2. **Given** a visible member's day counts, **When** others view the card, **Then** that member's avatar is marked as showed up today (their own local today).
3. **Given** a visible member joins / reaches 7 or 14 counted days / clears, **When** the feed loads, **Then** one feed moment appears for that event and can take the existing reactions (not on your own item).
4. **Given** a member leaves the program, **When** others view the feed and card, **Then** that member's program moments for that program are gone and they are not on the card.
5. **Given** a member's profile, **When** another member views it during a program, **Then** it shows "In the 30-Day Lean Cut · 9 days" and never the goal, weight or food.

---

### User Story 4 - My weekly summary and gentle hints (Priority: P2)

At the end of each program week the member gets a private summary built from their logs, with nothing to fill in: days counted this week, change in their 7-day weight average (if they weigh in), lifts improved, protein days (if that is their goal), and progress toward their goal ("−1.4 of 3 kg"). If something looks off, a single gentle hint appears: losing fast ("Down 1.3 kg this week. That's quick; a bit more food may help you keep strength") or lifts slipping ("Lifts have dipped two weeks running. An easier day or more sleep may help").

**Why this priority**: Turns the blueprint's weekly check-in and "when to adjust" rules into something automatic; valuable but secondary to counting.

**Independent Test**: A member with weigh-ins in two consecutive program weeks sees the summary with the weight change and, when the drop exceeds the threshold, the "quick" hint.

**Acceptance Scenarios**:

1. **Given** a finished program week, **When** the member opens the program page, **Then** they see that week's summary: counted days of the days in their window that week, lifts improved, and the weight change when both weeks have weigh-ins.
2. **Given** a "Lose weight 3 kg" goal and a baseline, **When** the latest 7-day average is 1.4 kg below baseline, **Then** the page shows "−1.4 of 3 kg" to the member only.
3. **Given** a member who never weighs in, **When** they view the summary, **Then** the weight line is omitted (no nagging), with one optional "Log a weigh-in to see your trend" link.
4. **Given** the 7-day average fell more than 1.0 kg versus the previous week's, **When** the summary is shown, **Then** the "quick" hint appears.
5. **Given** in the last two program weeks the member had at least 4 gym sessions, no lifts improved, and at least 2 sessions whose top set fell below the previous session of that exercise, **When** the summary is shown, **Then** the recovery hint appears.
6. **Given** any hint, **Then** it is shown only to the member, at most one per week, and never in the feed and never to other members.

---

### User Story 5 - Finishing: cleared, stickers, badge, share card (Priority: P3)

Reaching 7 and 14 counted days earns stickers; reaching the target earns the program's Cleared sticker and a "Program Cleared ×N" badge on the profile. When the program ends, the member gets a finale page and can make a share image ("30-Day Lean Cut · 23 days · Cleared"), optionally adding their weight change.

**Why this priority**: Celebration and retention for future programs; it builds on counting.

**Independent Test**: A member reaching their target sees the Cleared moment, the sticker on their profile and can generate the share image with or without the weight line.

**Acceptance Scenarios**:

1. **Given** a member's counted days reach the target, **Then** they see a one-time Cleared moment (fade, no scale or glow), receive the sticker, and their profile badge count increases.
2. **Given** the program has ended and results are final, **When** a member opens it, **Then** they see the finale: days counted, cleared or "finished", and (privately) their goal progress.
3. **Given** the share sheet, **When** the member turns on "Show my weight change", **Then** the image shows the kg change (never absolute weight); off by default.
4. **Given** a member who didn't clear, **Then** the finale says "You showed up 15 days. That's 15 more than zero." style wording and offers to look out for the next program.

---

### User Story 6 - Coach, foods and suggested targets (Priority: P3)

The member's AI coach knows they are in a program, which day it is, the day checks, counted days, what's left today and their private goal, so its notes can say "Day 12, on pace. Dinner still to log." The plan's staple foods are quick to log. On joining, the member may adopt the program's suggested targets with one tap.

**Why this priority**: Nice amplifiers of the core loop.

**Independent Test**: The coach's context for a joined member contains the program block; a member can log "Chapathi" from the built-in list.

**Acceptance Scenarios**:

1. **Given** a joined member, **When** their AI agent reads their full context, **Then** it includes the program name, day, length, checks, counted days, target, today's status and the member's own goal, and nothing about other members.
2. **Given** the food add panel, **When** a member searches "chapathi", "paneer bhurji", "palak paneer", "kootu" or "cucumber salad", **Then** a built-in item with a serving and macros is found.
3. **Given** a program with suggested targets (e.g. 2,050 kcal, 150 g protein), **When** a member joins, **Then** the join sheet offers "Use the program's targets" (off by default); only if chosen are their targets updated and confirmed.

---

### Edge Cases

- **Member in two programs**: a member may be in at most one live-or-upcoming program at a time; joining another asks to leave the first.
- **Hidden member** joins: counted in "N in" and "N showed up today"; never named, no avatar, no feed moments; they still get their own progress, stickers and badge.
- **Time zones**: "showed up today" uses each member's own local today; the program's live/upcoming/ended status uses the squad time zone.
- **Joined after the program ended / during draft**: not possible; Join is shown only for published, joinable programs.
- **Admin edits a live program**: name, pitch and guidelines can change; start date, length, day checks and clear days are locked once live (as with raids).
- **Admin cancels a program**: it disappears from cards; members keep stickers already earned; no further moments are posted.
- **Leaving after clearing**: the Cleared badge and stickers are kept; leaving only removes them from the card and feed.
- **Protein check without a target**: the check never passes until a target is confirmed; the card says "Set a protein target to count days".
- **Steps not synced**: "Moved" can still pass through a workout day; a "Steps" check never passes without synced data.
- **Pending photo meals**: count as logged meals for "Meals logged"; they don't add protein until estimated.
- **Leaderboard/nutrition sharing off**: program progress (counted days) is still visible to other members unless the member is hidden; it reveals no food or calorie data.
- **Program changes nothing else**: guidelines never alter food or workout entries, and diverging from the suggested rotation is never flagged.

## Requirements *(mandatory)*

### Functional Requirements

**Programs (admin)**

- **FR-001**: Admins MUST be able to create, edit, publish, cancel and delete (draft or upcoming only) programs from the admin panel. Non-admins MUST NOT see drafts or admin controls.
- **FR-002**: A program MUST have: name, short pitch, start date (squad time zone), length (7–60 days), day checks (one or more of Meals logged with N 1–5, Moved, Protein hit, Steps with X), clear days (the number of counted days that clears the full program: between half and all of its days, default ⅔ of the days rounded up, e.g. 20 of 30), and guideline content: free-text sections (e.g. meal structure, rotation, swaps) and an optional focus line per program week. It MAY carry suggested daily calorie and protein targets.
- **FR-003**: Program status (draft, upcoming, live, settling (the 2 days after the last program day, while edits can still change results), ended, cancelled) MUST be derived from the clock on every read; at most one program may be live at a time and at most 3 upcoming.
- **FR-004**: Once a program is live, its start date, length, day checks and clear days MUST be locked; text content stays editable.

**Joining**

- **FR-005**: Members MUST be able to join a published program from its upcoming state until 7 days after its start (inclusive of day 7), and leave at any time.
- **FR-006**: On joining, a member MUST pick exactly one goal: lose weight (0.5–10 kg, 0.5 steps), hit protein, or build the habit. They MAY change it while the program is not ended. The goal MUST be visible only to the member (and their own AI agent).
- **FR-007**: Choosing "hit protein" without a confirmed protein target MUST require confirming one in the same flow.
- **FR-008**: A member MUST be in at most one upcoming or live program at a time.

**Counting**

- **FR-009**: The system MUST decide whether each day in a member's window counts using only existing food, workout, step and weight data, per the Counting rules; members MUST NOT need any program-specific logging. The day checks are the program's and identical for every member; the member's goal MUST NOT change whether a day counts.
- **FR-010**: Counted days MUST follow later edits within the edit window; a member's target MUST be ceil(clear days × days in their window ÷ program length); Cleared MUST be awarded once when counted days reach the target and kept thereafter.
- **FR-011**: The system MUST show, for today, which checks are still open in plain words, and MUST never use "missed", "failed", "broken" or red states for past days.
- **FR-012**: Calories eaten MUST never decide whether a day counts.

**Squad**

- **FR-013**: The Squad page MUST show the current program card (upcoming with Join, or live with day, members in and showed-up-today count) for every member; Workouts MUST show a compact version of the card on today.
- **FR-014**: All signed-in squad members (whether or not they joined) MUST see, for each visible joined member, only: that they joined, their counted-day count, whether today counted, milestones reached and cleared. Hidden members MUST appear only in unnamed counts. Avatars MUST be ordered by join time, never by progress, and nothing in the program MUST be ranked or sorted by progress, weight or calories.
- **FR-015**: Feed moments MUST be posted for visible members on join, 7 counted days, 14 counted days and cleared, accept the existing reactions, and be removed if the member leaves or the event stops being true before cleared (e.g. a 7-day moment after edits drop them to 6).
- **FR-016**: A member's profile MUST show their current program and counted days, and "Program Cleared ×N" when N ≥ 1.

**Summary and hints**

- **FR-017**: After each program week the member MUST see a private weekly summary: days counted that week, lifts improved, protein days when the goal is protein, and change in 7-day average weight when weigh-ins exist in both weeks.
- **FR-018**: For a lose-weight goal, the member MUST see progress as kg change from a baseline: the 7-day average weight up to their join day, or, if none, their first weigh-in in the window.
- **FR-019**: The system MUST show at most one private hint per program week: "quick loss" when the 7-day average fell by more than 1.0 kg versus the previous week, else "recovery" per the rule in User Story 4 scenario 5.

**Finish**

- **FR-020**: Members MUST receive stickers at 7 and 14 counted days and a Cleared sticker; these are kept after the program ends, after leaving and after cancellation.
- **FR-021**: After the program ends the member MUST see a finale and be able to create a share image with name, counted days and cleared/finished, plus the kg change only if they turn it on.

**Coach, foods, targets**

- **FR-022**: The member's AI agent context MUST include their own program block (name, day, length, checks, counted days, target, today's open checks, goal) and nothing about other members.
- **FR-023**: Built-in foods MUST include chapathi/roti, paneer bhurji, palak paneer, vegetable kootu/kurma and cucumber-carrot salad, each with a serving and macros.
- **FR-024**: When a program carries suggested targets, the join flow MUST offer adopting them (off by default); only an explicit choice updates and confirms the member's targets.

**Constraints**

- **FR-025**: Programs MUST NOT award league points or affect any board, streak or raid.
- **FR-026**: Program data MUST never be served to anonymous visitors, and goal, weight, food and progress details MUST never be written to logs.
- **FR-027**: All program wording MUST be encouraging and plain; the copy lives with the rest of the squad wording.

### Key Entities

- **Program**: name, pitch, start date, length, day checks (with parameters), clear days, guideline sections, focus per week, optional suggested targets, status inputs (published, cancelled), created/updated by admin and when.
- **Membership**: one member in one program: join date, goal type and amount, left (if they left), cleared date, milestones reached; the final count is derived from its counted days once the program has ended.
- **Program day result** (derived, not entered): for a member and date, which checks passed and whether the day counts.
- **Weekly summary** (derived): per member per program week: counted days, lifts improved, protein days, weight change, hint.
- **Program moment**: feed item for joined / 7 days / 14 days / cleared, with reactions.
- **Program sticker**: per member per program milestone, kept permanently.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A member can go from seeing the Upcoming card to joined in under 30 seconds and at most 3 taps after the card.
- **SC-002**: 100% of program progress is derived from existing logs: a joined member who never opens the program page still has every qualifying day counted.
- **SC-003**: A logged change that makes today count is reflected on the member's card the next time it is shown, within the same session.
- **SC-004**: At least 70% of members who join the first program have at least 10 counted days by its end.
- **SC-005**: No screen, feed item, response or log available to another member contains any member's goal, weight, weight change, food or calories from this feature (verified by schema and test review).
- **SC-006**: Zero instances of "missed", "failed", "broken" or punitive colour for past program days in the shipped wording.
- **SC-007**: An admin can publish a new program from the admin panel in under 5 minutes without code changes.

## Assumptions

- **Day rule per program, not per goal** (confirmed in Clarifications): everyone in a program is held to the same day checks so "N showed up today" means the same thing for everyone.
- **Lean Cut checks** = 2 meals logged + moved (workout day or step goal). Any two of the five meals count, so members who eat breakfast aren't penalised.
- **Clear days**: ⅔ of the days rounded up (20 of 30) by default, confirmed in Clarifications; late joiners get a scaled target; joining closes 7 days after start.
- **Admin-only creation** in v1; programs are announced in-app only (no push, email or public landing page).
- **Milestones** at 7 and 14 counted days plus Cleared, independent of program length (programs shorter than 14 days skip the 14 milestone).
- **One program at a time** per member, at most one live program squad-wide (confirmed in Clarifications); a member in the live program can't join an upcoming one until the live one ends or they leave it.
- **Weekly summary** weeks are program weeks (days 1–7, 8–14, …), not calendar weeks; a partial last week gets a summary too.
- **Guideline content** is plain text sections (no images) in v1; the Lean Cut blueprint is entered by an admin, not hard-coded.
- **Constitution**: a MINOR amendment (2.11.0) to principle VI will allow the program figures listed in FR-014; it ships with this feature.
- **No backfill**: programs start fresh; past logs before a member's join day never count.
