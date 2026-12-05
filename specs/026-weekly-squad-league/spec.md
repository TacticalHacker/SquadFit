# Feature Specification: Weekly Squad League

**Feature Branch**: `026-weekly-squad-league`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "SquadFit — Weekly Squad League (spec, Dec 5, 2026): one weekly points league at the top of the Squad page, with movement, gaps, a rival card, monthly titles replacing the boards, and a feed grouped by session." (Full source text is in the `/speckit-specify` invocation for this branch.)

## Context

The Squad page today has 7 separate monthly top-3 boards, the Hall of Fame sits last, several boards are empty (Steps, Current strength, Protein, PR jump), nothing shows rank changes or the gap to the person above, the monthly reset is slow, and the feed can fill with one member's PR cards. This feature adds one weekly points league that answers "who's winning this week", shows movement, and gives each member a named rival. The monthly boards become titles, and the feed groups by session.

### Constitution check

- **VI (Members-Only Visibility)**: already allows members visible on the leaderboard to appear on a squad leaderboard with scores and streaks. The league ranks **points** (days, targets, PRs, steps days, protein days), never kg, volume or bodyweight, so it fits VI as written. Raid kg stays unranked. Steps and protein points must respect "Share my steps" and "Share my nutrition" (see FR-006), because a points breakdown otherwise reveals them. A one-line clarifying amendment is still recommended so the rule can't be lost: *"A weekly points league may rank members; points never come from absolute weight lifted, volume or bodyweight."* (MINOR bump, 2.10.0, done at `/speckit-plan`.)
- **V (Server-Authoritative, Fair Scoring)**: points, ranks, freezes and titles are computed on the server. The formula is documented below with worked examples. No points come from calories, so overeating is never rewarded. Protein points reward hitting your own confirmed protein target only.

## Scoring (normative)

| Action | Points | Cap |
|---|---|---|
| Workout day (at least 1 ticked set or one activity entry on that local date) | +10 | 1 per day |
| Weekly target hit (workout days this week reach the member's weekly target) | +25 | once a week, awarded on the day the target is reached |
| Each workout day beyond the target | +5 | 2 per week |
| PR (feature 019 PR on an exercise with at least 3 earlier sessions, FR-004) | +15 | 3 per day, 6 per week |
| Steps day (8,000 or more synced steps) | +5 | 1 per day |
| Protein target hit (own confirmed target) | +5 | 1 per day |
| Streak bonus: current streak of 14+ workout days when the week starts | +10 | once a week, awarded with the week's first workout day |

**Worked examples**

1. Target 4: 4 workout days (40) + target (25) + 3 PRs (45) + 3 steps days (15) = **125**.
2. Target 3: 6 workout days (60) + target (25) + 2 extra days capped (10) + 0 PRs = **95**. The 3rd extra day earns 0.
3. Target 3, 5 PRs on Monday and 3 on Tuesday: Monday earns 3 (daily cap, 45), Tuesday earns 3 (weekly cap of 6 reached, 45) = 90 from PRs. Any later PR that week earns 0.
4. Week starts with a 16-day streak, target 4, member then logs 2 workout days only: 10 (streak) + 20 = **30**, no target bonus.
5. Member logs only unticked (draft) sets all week: **0**, listed under "not started".

A member training to target and logging well scores about 70–130 points a week, however much they lift.

## Clarifications

### Session 2026-12-05

- Q: Which rule decides when a PR earns league points? → A: Feature 019's PR definition and jump hold, plus a league-only baseline of at least 3 earlier sessions of that exercise. The source spec's ">25% held until matched" rule is not used.
- Q: What happens to the all-time Hall of Fame records? → A: Kept as a secondary "Records" view linked below the Title race.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See who's winning this week (Priority: P1)

A member opens Squad and the first thing they see is this week's league: everyone with points, ranked, with each person's movement since yesterday, and their own row highlighted with how far behind the person above they are (or how far ahead if they're #1). Tapping any row shows that member's points breakdown for the week.

**Why this priority**: It is the core of the feature. It gives the page one clear winner and a reason to come back every day.

**Independent Test**: Seed four members with workout days, PRs and steps days in the current week. Open `/squad` and check ranks, points, ▲/▼/— movement, the "not started" group and the viewer's gap line against hand-computed values.

**Acceptance Scenarios**:

1. **Given** it is Saturday 5 Dec and the week runs Mon 30 Nov – Sun 6 Dec, **When** a member opens Squad, **Then** the league is the first section, with the header "This week · Mon 30 Nov – Sun 6 Dec" and members ranked by points.
2. **Given** the viewer is #2 with 100 points and #1 has 112, **When** the board renders, **Then** the viewer's row is highlighted and reads "12 behind <name of #1>".
3. **Given** the viewer is #1 with 112 and #2 has 104, **Then** their row reads "8 ahead of <name of #2>".
4. **Given** a member was #2 at the start of today and is now #1, **Then** their row shows ▲1. A member with no change shows —.
5. **Given** two members have 0 points this week, **Then** they are listed together at the bottom under "Not started this week", without ranks.
6. **Given** two members both have 71 points, **Then** they share the rank, and whoever reached 71 first is listed first.
7. **Given** the viewer taps a row, **Then** a breakdown opens showing that member's week by action, e.g. "4 days 40 · target 25 · 3 PRs 45".
8. **Given** a member saves a set that makes their first workout day of the week, **When** the board is next read, **Then** their points include +10 without any delay beyond the save itself.

---

### User Story 2 - Weekly close, champion crown and history (Priority: P1)

At Sunday 23:59 in the squad timezone the week closes: ranks freeze, the #1 becomes the champion and wears a 👑 crown on their avatar across the app until the next close. Members can browse past weeks and see each member's crown count on their profile.

**Why this priority**: Without a close the league never produces a winner; the crown is the reward.

**Independent Test**: Seed a finished week, advance the clock past Sunday 23:59 in the squad timezone, read the league and check the frozen ranks, the champion, the crown on avatars and the history entry. Then edit a past-week entry and check the frozen ranks and crown stay the same.

**Acceptance Scenarios**:

1. **Given** it is Sunday 18:00 or later, **Then** the board header shows a countdown, e.g. "Ends in 5h 40m". Before Sunday 18:00 it shows "Ends in 1d 15h"-style text.
2. **Given** the week closed with Amit #1, **When** any member views avatars in the board, feed, squad strip, profiles or the app header during the next week, **Then** Amit's avatar shows a 👑.
3. **Given** it is Monday and nobody has scored yet this week, **Then** the board shows last week's podium (top 3) instead of an empty list. It switches to this week's board as soon as anyone scores.
4. **Given** a member edits an entry from a closed week, **Then** that member's breakdown for that week shows the new points, but the frozen ranks and the champion do not change.
5. **Given** a member opens "Past weeks", **Then** they see each closed week with its winner and their own rank that week.
6. **Given** a member has been champion 3 times, **Then** their profile shows "👑×3".

---

### User Story 3 - Workouts snippet and rank toast (Priority: P2)

On the Workouts screen, the squad strip gets one league line under "x of N trained today": "#2 this week · 12 behind Amit", which opens the league. Before scoring this week it reads "Log today to join the league". When a save changes the member's points or rank, a short toast confirms it: "+25 pts · you're #1 👑".

**Why this priority**: It brings the league to where members spend their time, but needs Story 1 first.

**Independent Test**: As a member with 0 points, open Workouts and check the "join" line. Tick a set and save, check the toast, then check the line now shows the rank and gap.

**Acceptance Scenarios**:

1. **Given** the member has 0 points this week, **Then** the strip line reads "Log today to join the league".
2. **Given** the member is #2, 12 behind Amit, **Then** the strip reads "#2 this week · 12 behind Amit", and tapping it opens the league on Squad.
3. **Given** a save earns +25 (target hit) and moves the member to #1, **Then** a toast shows "+25 pts · you're #1 👑". A save that earns points without changing rank shows "+N pts". A save that earns nothing shows no league toast.

---

### User Story 4 - Rival card (Priority: P2)

Under the board, each member sees the person directly above them and exactly what it takes to pass them this week, e.g. "Catch Amit · 12 pts — 1 workout (+10) and 1 PR (+15) gets you there."

**Why this priority**: It turns the ranking into a concrete next step, but the board works without it.

**Independent Test**: Seed a 4-member week with known gaps, caps already used and days left. Check the rival name, gap and the suggested path for the viewer, including an out-of-reach case.

**Acceptance Scenarios**:

1. **Given** the viewer is 12 behind the member above, today is Saturday, and they have not trained today, **Then** the card suggests the smallest combination of still-available actions that closes the gap, e.g. "1 workout (+10) and 1 PR (+15)".
2. **Given** the viewer is #1, **Then** the card shows who is closest behind: "Roshan is 12 pts behind you".
3. **Given** no combination of actions left this week can close the gap (caps used, days left), **Then** the card reads "Out of reach this week · next week starts Monday".
4. **Given** the viewer has 0 points, **Then** the card is replaced by "Log a workout to join this week's league".
5. **Given** fewer than 3 members have points this week, **Then** the rival card is hidden.

---

### User Story 5 - Session feed cards and league events (Priority: P3)

The feed shows one card per member session (same member, same local day) instead of one card per PR: "Amit · Chest day · 6 exercises · 3 PRs", expandable to list the PRs. Reactions go on the session card. Sessions without PRs also get a card. League moments get small cards: "Roshan passed Nikhil → #2", "Amit is this week's champion 👑", "Swathi earned Iron Streak".

**Why this priority**: It fixes the crowded feed and gives effort visibility, but the league stands without it.

**Independent Test**: Seed one member's session with 3 PRs and another member's session with no PRs. Check the feed shows two session cards, that reactions apply to the session, and that a rank pass creates one "passed" card per member per day at most.

**Acceptance Scenarios**:

1. **Given** Amit logged 6 exercises with 3 PRs on one day, **Then** the feed has one card "Amit · Chest day · 6 exercises · 3 PRs", and expanding it lists each PR (e.g. "Machine Pec Fly 65×10 +5 kg").
2. **Given** a member logged a session with no PRs, **Then** it still appears as a session card.
3. **Given** a viewer reacts 🔥 on a session card, **Then** the reaction is on the session, and the owner gets one notification for it.
4. **Given** Roshan passes Nikhil twice in one day, **Then** at most one "Roshan passed Nikhil → #2" card is created for Roshan that day.
5. **Given** the week has closed, **Then** a "<name> is this week's champion 👑" card appears on Monday.
6. **Given** a month has closed, **Then** each title awarded creates one "<name> earned <title>" card on the 1st.

---

### User Story 6 - Monthly titles and title race (Priority: P3)

The 7 monthly boards are replaced by 7 monthly titles. During the month, a compact "Title race" lists each title's current leader and the runner-up's gap. At month close each title goes to one member and shows as a chip on their avatar and profile for the following month.

**Why this priority**: It removes empty boards and gives a monthly goal, but depends on the league (League Champ) and is the last rollout step.

**Independent Test**: Seed a month where 3 titles have at least 2 qualifying members and 4 do not. Check the title race shows only those 3 with leader and gap; advance past month end and check awards, chips and the feed cards.

**Acceptance Scenarios**:

1. **Given** PR Machine has Amit on 8 and Roshan on 5, **Then** the title race shows "PR Machine · Amit 8 · Roshan 5".
2. **Given** only one member has any steps days of 8,000 or more this month, **Then** Step Lord is not shown.
3. **Given** December closes, **Then** on 1 January each title with at least 2 qualifiers is awarded, and the winner shows that title chip on avatar and profile throughout January.
4. **Given** a member holds 3 titles, **Then** their avatar chips show the first 2 and "+1".

---

### User Story 7 - New Squad page order, bodyweight moved off Squad (Priority: P3)

The Squad page shows, in order: League board, Rival card, Raid, Feed, Title race. Bodyweight logging moves to the member's own profile, visible only to them. The squad weight trend stays available only to members who opted in to share theirs.

**Why this priority**: Layout cleanup; it finishes the redesign.

**Independent Test**: Open `/squad` and check section order and that no bodyweight card is present; open your own profile and check the bodyweight card is there; open another member's profile and check it is not.

**Acceptance Scenarios**:

1. **Given** any member opens `/squad`, **Then** sections appear in the order League board, Rival card, Raid, Feed, Title race (with a "Records" link below it), with no bodyweight card.
2. **Given** a member opens their own profile, **Then** they see their bodyweight card with Log weight. Other members never see it.
3. **Given** a member has "Share my weight trend with the squad" on, **Then** they can open the squad trend from their weight page. A member with it off does not see the squad trend link.

### Edge Cases

- **Mid-week joiner**: earns normally from their first workout; no catch-up points; streak bonus only if their streak was already 14+ when the week started.
- **Member hidden from the leaderboard**: not shown to others on the board, in rival cards, "passed" cards, titles or title race. They still see the board with a notice that they are hidden, and still earn points for themselves. A hidden member can't be champion; the next visible member is.
- **Member leaves or is deleted**: removed from the current week; closed weeks keep their row as "Former member".
- **Late edit after close**: changes that member's breakdown for the closed week only; frozen ranks, the champion and crowns stay.
- **Squad of 2**: board shows; rival card hidden (fewer than 3 with points).
- **Edits inside the week that remove a workout day**: points recalculate down at once; a rank change may produce ▼ movement but no "passed" card is deleted retroactively for the other member.
- **Week boundary vs member timezone**: an entry counts in the league week containing the entry's own local date (see Assumptions).
- **Weekly target changed mid-week**: the week's target bonus and extra days use the target in force at the end of that week (live weeks use the current target), matching how weeks are stored today.
- **PR on an unticked set**: earns nothing until ticked and saved.
- **Nobody scores all week**: the week closes with no champion and no crown; history shows "No winner".
- **Tie for #1 at close**: the member who reached the final score first is champion.
- **Title tie**: the member who reached the value first wins.

## Requirements *(mandatory)*

### Functional Requirements

**Scoring**

- **FR-001**: The system MUST award points exactly per the Scoring table and caps above, and MUST compute every member's weekly total from individual point events so any total can be broken down and recomputed.
- **FR-002**: Only ticked (done) sets and activity entries MUST count. Draft or unticked sets MUST earn nothing.
- **FR-003**: Points MUST NOT come from kg lifted, volume, bodyweight or calories in any form.
- **FR-004**: A PR earns points only when it is a PR under the app's single PR definition (feature 019: Weight > Rep > e1RM PR, first session a baseline, ties and 0 kg never count, a jump of more than 50% and more than 20 kg held until the member confirms "Looks right") **and** the exercise has at least 3 earlier sessions (local days with a ticked set). The 3-session baseline applies to league points only; the PR badge, feed and profile PR boards keep feature 019's rule. At most 3 PRs per day and 6 per week score.
- **FR-005**: The streak bonus MUST use the member's streak in workout days (feature 024) as it stood at the start of the week (Monday 00:00 squad time).
- **FR-006**: Steps-day points MUST be earned only while the member has "Share my steps" on, and protein points only while the member's nutrition sharing is not `off` and their targets are confirmed, so the league never reveals data the member hasn't shared.
- **FR-007**: Points MUST update whenever any gym, activity, food, steps or target write changes the underlying facts, including writes by the member's AI agent.

**League board**

- **FR-008**: The league board MUST be the first section on `/squad` and show the week dates, a countdown ("Ends in …", minutes-level from Sunday 18:00), and ranked rows with avatar, name, points and movement (▲N / ▼N / —) since the rank snapshot at 00:00 squad time today.
- **FR-009**: The viewer's row MUST be highlighted and show the gap to the member directly above ("N behind <name>"), or their lead over #2 when #1 ("N ahead of <name>").
- **FR-010**: Members with 0 points MUST be listed together under "Not started this week", unranked, and never as last.
- **FR-011**: Members with equal points MUST share a rank and be ordered by who reached that total first.
- **FR-012**: Tapping a row MUST show that member's breakdown for the week grouped by action type with counts and points.
- **FR-013**: Members hidden from the leaderboard MUST be excluded from everything other members see in the league (board, rival, feed league cards, titles, crowns).

**Weekly cycle**

- **FR-014**: A league week MUST run Monday 00:00 to Sunday 23:59 in the squad timezone. At close, ranks and points MUST be frozen into a week record with the champion (#1).
- **FR-015**: The champion's avatar MUST show a 👑 everywhere member avatars appear in the app until the next close.
- **FR-016**: On Monday, until any member scores, the board MUST show last week's top 3.
- **FR-017**: Members MUST be able to view past weeks: each week's winner and the viewer's own rank. Profiles MUST show the member's crown count ("👑×N") when it is at least 1.
- **FR-018**: Edits to a closed week MUST update that member's breakdown but MUST NOT change the frozen ranks, points shown on the history list, or the champion.

**Rival card**

- **FR-019**: Directly under the board, the system MUST show the viewer's rival (member directly above) with the gap and the smallest set of actions still available this week that would close it, respecting every cap and the days left (today counts only for actions not yet earned today), preferring workouts, then PRs, then steps days, then protein days, and counting the target bonus and extra-day points a workout would trigger.
- **FR-020**: If nothing left this week can close the gap, the card MUST read "Out of reach this week · next week starts Monday". If the viewer is #1, it MUST show who is closest behind and by how much. If the viewer has 0 points, it MUST show "Log a workout to join this week's league" instead. If fewer than 3 visible members have points, the card MUST be hidden.
- **FR-021**: The rival path MUST only suggest steps or protein actions the viewer can actually earn (FR-006).

**Workouts snippet**

- **FR-022**: The Workouts squad strip MUST show "#R this week · N behind <name>" (or "N ahead of <name>" at #1) linking to the league, and "Log today to join the league" when the member has 0 points.
- **FR-023**: After a save that earns points, the app MUST show a short toast with the points earned, and the new rank when it changed ("+25 pts · you're #1 👑"). The client MUST only display figures returned by the server.

**Feed**

- **FR-024**: The feed MUST show one card per member session (same member, same local day) with a session label, exercise count and PR count, expandable to list each PR; sessions without PRs also get a card. Individual PR feed cards MUST no longer appear.
- **FR-025**: Reactions MUST attach to the session card, and existing reactions on individual PR cards MUST be carried over to that day's session card (one per reactor and type).
- **FR-026**: The feed MUST show league event cards: "<A> passed <B> → #R" (at most one per member per day, both members visible), "<name> is this week's champion 👑" (Monday), "<name> earned <title>" (1st of the month).

**Monthly titles**

- **FR-027**: The 7 monthly boards MUST be replaced by 7 titles: Most Consistent (most workout days), Iron Streak (longest current streak at month end), PR Machine (most scoring-eligible PRs), Biggest Leap (biggest % jump in estimated 1-rep max on any lift, best this month vs best before this month), Step Lord (most 8,000+ steps days), Protein Pro (most protein-target days), League Champ (most weekly crowns in the month).
- **FR-028**: During the month a "Title race" section MUST list each title with its leader and the runner-up with their values. A title with fewer than 2 qualifying members (value above zero, subject to FR-006 and FR-013) MUST be hidden.
- **FR-029**: At month close each shown title MUST be awarded to one member and shown as a chip on their avatar and profile for the following month; chips show the first 2 titles, then "+N".
- **FR-030**: "Current strength" MUST no longer be ranked; it remains a personal stat on the member's own profile. The all-time Hall of Fame records (best estimated 1-rep max per lift, Big 3 total, longest streak) stay as a secondary "Records" view, linked below the Title race; they are not part of the league, titles or points.

**Page order and bodyweight**

- **FR-031**: `/squad` MUST show, in order: League board, Rival card, Raid, Feed, Title race. Existing one-time prompts and the hidden-member notice stay above the league.
- **FR-032**: The bodyweight card MUST stay on `/squad` (under the feed) and also appear on the member's own profile, visible only to them (revised 2026-12-05 at the member's request). The squad weight trend MUST be reachable only by members who share their own trend.

**Privacy and logs**

- **FR-033**: League, rival, breakdown, title and feed responses MUST NOT carry kg totals, bodyweight, calories, timezone or username of other members; PR lines in an expanded session card show the same figures PR feed cards show today.
- **FR-034**: League data MUST NOT be written to logs (points, ranks, names, breakdowns).

### Key Entities

- **Points event**: one scoring fact for a member in a league week: type (workout day, target, extra day, PR, steps day, protein day, streak bonus), points, the local date, a reference to its source (entry or PR), and when it was earned. Weekly totals and breakdowns are derived from these.
- **League week**: a closed week for the squad: week start, each member's frozen rank and points, and the champion.
- **Rank snapshot**: each member's rank at 00:00 squad time, used for movement.
- **Title award**: squad, month, title, member.
- **Session card**: the feed item for one member's workout day, carrying the PR list and reactions.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On `/squad`, a member can tell who is #1 this week and their own gap to the person above without scrolling or tapping.
- **SC-002**: For every seeded test week, every member's points equal the hand-computed total from the Scoring table and caps (100% match), including draft sets and baseline PRs earning nothing.
- **SC-003**: After a save, the member's new points and rank are visible on their next view of Squad or Workouts, with no manual refresh beyond the save.
- **SC-004**: No member with 0 points is ever shown with a rank.
- **SC-005**: No Squad page section is ever shown empty: titles with fewer than 2 qualifiers and the rival card for squads with fewer than 3 scorers are hidden.
- **SC-006**: The feed's latest 5 cards can never all come from one member's single day; one member's day is at most one session card.
- **SC-007**: No league, title, rival or feed response contains kg totals, bodyweight, calories or unshared steps/nutrition for another member (checked by schema).

## Assumptions

- **Squad timezone**: "the squad's timezone" is the existing squad setting (`Asia/Kolkata` default, set by the operator); squads have no creator yet.
- **Week attribution**: a point event belongs to the league week (Mon–Sun dates) containing the entry's own local date in the member's timezone, matching how weeks are bucketed for streaks today. The freeze happens at Sunday 23:59 squad time; anything later for that week only changes the breakdown.
- **Weekly target**: the member's existing weekly target (1–7, default 3).
- **Steps threshold**: the league's steps day is a fixed 8,000 steps for everyone (fairness), independent of each member's own step goal.
- **Session label** ("Chest day") is derived from the muscle group with the most ticked sets that day; "Mixed session" when no group leads; an activity-only day uses the activity name.
- **Late steps**: league points follow writes for the member's edit window (today and the 2 previous days); steps synced for older days don't change league points.
- **Toast**: the league toast follows gym saves (the screen that has a save toast); activity saves update points silently.
- **Leaving**: there is no "leave squad" action today; a deleted account is the "former member" case.
- **Backfill**: rollout seeds point events for the current week only; earlier weeks have no league history. December titles are awarded on 1 January 2027 from existing month data plus the league's crowns (League Champ counts only weeks that ran in the league).
- **Rollout order** follows the source spec: constitution amendment and points (with backfill) → board + Workouts snippet → rival card → feed grouping + league events → titles.
- **Out of scope**: multiple squads, push notifications for league events, MCP/AI access to the league (agents keep `leaderboard: null`).
