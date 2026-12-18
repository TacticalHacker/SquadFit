# Feature Specification: SquadFit Wrapped 2026 (Ghost race + Roast mode)

**Feature Branch**: `038-squadfit-wrapped`

**Created**: 2026-12-18

**Status**: Draft

**Input**: Owner request: "SquadFit Wrapped" year-in-review for the squad, out on **30 December 2026**, built around two
ideas: **Ghost race** (an animated replay where each member's workouts race week by week, showing who pulled ahead
when) and **Roast mode** (optional cards that gently mock your own stats). The owner's full draft (pasted in the
`/speckit-specify` invocation on 2026-12-18) is kept here: its product decisions are in the sections below, and its API
shape, data sources, code map and delivery plan are in **Planning input** at the end for `/speckit-plan`.

## Context

The squad has about six weeks of history (the app's first commit is 2026-11-11). Wrapped turns it into a short story
the member taps through: a replay of the squad's workout days as a race, their own result, a few optional jokes about
their own habits, and one image to share. Nothing new is logged or stored; everything is worked out from logs the app
already keeps.

**Mockups** (sample data, dark theme) are in [mockups/](mockups/):

| File | What |
|---|---|
| `mockups/wrapped-flow-iphone.png` | Every screen in order, iPhone 402×874: 1 cover, 2–4 ghost race (week 3, week 4, final), 5 your race, 6 roast opt-in, 7–9 roasts, 10 share |

The draft also lists a Galaxy S25 (360×780) flow, per-screen PNGs at 2×, a race GIF and the 1080×1920 share PNG;
those files were not provided with the request. The mockups are the visual target. Where a mockup and this spec
disagree, **this spec wins** (see "Mockup differences").

### Constitution check

- **VI (Members-Only Visibility)**: the race shows other members' weekly **workout-day counts** to signed-in members
  only, and only for members visible on the leaderboard. Those counts are already visible today (profile heatmap and
  timeline, streaks, the league's workout-day points), so the in-app race fits VI as written. Nothing is ranked by kg,
  volume or body weight. Roasts are built from the caller's own data and shown only to them. The **share image**
  leaves the app, so it carries only the viewer's own figures: other runners are unnamed dots spaced evenly by
  finishing place, never at their totals (FR-041), so no other member's number reaches the image and VI needs no
  amendment.
- **V (Server-Authoritative, Fair Scoring)**: the server computes every runner's weekly counts, final place and total.
  The week-by-week replay (running totals, places, leaders, captions) is derived from those numbers by the same shared
  rules on both sides, so the browser never decides a place on its own. Weeks use each member's own timezone.
- **III (Test-First Domain Logic)**: race rules (totals, places, leaders, lead changes, captions, comeback) and roast
  rules are pure functions, written test first under the lean-test rule.
- **VII (Simplicity)**: no new stored data, backfill or scheduled job; the open window is a date check.

## Clarifications

### Session 2026-12-18

Owner defaults, chosen so the feature fits the date. The owner may change any of them before `/speckit-plan`.

- Q: What do runners race on? → A: **Workout days** (the existing definition: gym strength with a ticked set, gym
  cardio, or any activity entry), counted per Mon–Sun week. Never kg, volume or body weight (constitution VI). League
  points were the alternative.
- Q: Who gets roasted? → A: **Only yourself.** No member ever sees a roast of someone else.
- Q: Where is the Roast mode choice stored? → A: On the phone only. Roasts are the member's own data, so they are
  returned to the caller whatever the choice; the choice only decides whether they show.
- Q: Which period does Wrapped cover? → A: From the Monday of the squad's first workout week up to **Sunday
  27 December 2026**. The last days of December are not in it.
- Q: When can members open it? → A: From **30 December 2026 00:00** to **31 January 2027 23:59**, squad timezone.
  Admins can preview it at any time.
- Q: Is Wrapped a new backend store? → A: No. It is computed on read from data that already exists. No new items, no
  backfill, no scheduler.
- Q: Where do other runners' dots go on the share image? → A: **Spaced evenly by finishing place**, never at their
  totals, so no other member's workout count leaves the app and constitution VI needs no amendment (owner, after
  `/speckit-specify`).
- Q: Once a member has watched Wrapped, what does the `/squad` card do for the rest of the window? → A: It **folds to
  a one-line "Replay your 2026 Wrapped" row**, still first on `/squad`, after the member has opened Wrapped once. The
  "opened" flag is kept on the phone, so a member on a new device sees the full card once more.
- Q: Besides the `/squad` card, is Wrapped announced on the Workouts screen? → A: **Yes, one line in the Workouts
  squad strip** ("Your 2026 Wrapped is here") that opens `/wrapped`, shown until the member opens Wrapped on that
  phone (same flag). No notification and no server work.
- Q: What happens after a member skips or turns roasts off? → A: **"Off" sticks**: Skip and Turn off roasts save
  "off" and the opt-in card never comes back (asking again would read as nagging). A small **Turn roasts on** link at
  the end of Wrapped (the share card) lets anyone opt back in at any time (owner, after `/speckit-plan`).
- Q: How are the entry points (the `/squad` card and the strip line) checked before they go live? → A: **Both**: a
  **dev-stage-only override of the opening date**, so the 28 Dec device test can see them while there is still time to
  fix them, **and** a quick live check on production just after 00:00 on 30 Dec (owner, after `/speckit-plan`).
- Q: Does Wrapped open by itself? → A: **Yes, once.** From 30 December, the first time a member arrives on the
  Workouts screen on a phone, `/wrapped` opens without a tap, and ✕ returns them to Workouts. The card and the strip
  line stay, and one constant switches this off (owner, after `/speckit-implement`).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Watch the Ghost race (Priority: P1)

A member opens Wrapped from the Squad page and taps through story cards. The Ghost race plays: one lane per member,
each avatar moving right as their workout days add up, one week at a time, with a caption for what happened that week.
Then a "Your race" card shows their finishing place, their place each week and who led each week.

**Why this priority**: It's the squad moment: competition and motivation are SquadFit's main goal, and this is the card
people will talk about.

**Independent Test**: With 3+ visible members who trained in the period, open `/wrapped` on 30 Dec. The race plays every
week of the period, the leader has a crown, the finish order matches each member's total workout days, and "Your race"
shows the right place and gap.

**Acceptance Scenarios**:

1. **Given** Wrapped is open, **When** the member opens `/wrapped`, **Then** they see the cover card, then the race,
   then "Your race".
2. **Given** the race card, **When** it plays, **Then** each week's step moves every avatar from last week's total to this
   week's total in about 1.2 s, leaves a dashed ring where the avatar was last week, updates the week chip
   ("Week 4 · Dec 7–13") and the caption, and pauses about 1.3 s before the next week.
3. **Given** the race is playing, **When** the member taps pause or drags the week scrubber, **Then** it stops on that
   week and shows its caption.
4. **Given** the race has finished, **When** it reaches the last week, **Then** the title reads "Ghost race · Final", the
   rings disappear and the replay button shows.
5. **Given** two members have the same total, **Then** they share a place ("tied 3rd"), and every member tied for the
   most days gets a crown.
6. **Given** "Your race", **Then** it shows: place ("2nd of 5"), total workout days, the gap line, a line chart of their
   place each week, who led each week (one avatar per week) and, when it applies, "Comeback of the race".

---

### User Story 2 - Roast mode (Priority: P2)

After "Your race", a card asks "Want your year roasted?". If the member taps **Roast me**, they get up to 3 roast cards
about their own habits, each with a big number, a one-line roast and what it's based on. **Skip** goes straight to the
share card.

**Why this priority**: It's the funniest, most shareable part, but Wrapped works without it.

**Independent Test**: Seed a member with 4 leg days and 19 chest/back days, no Sunday workouts and 17 unticked sets.
Tap **Roast me**: three cards show those numbers. Turn roasts off: no roast cards show, the share card has no
roast, and reopening Wrapped doesn't ask again. **Turn roasts on** on the share card brings the three cards back.

**Acceptance Scenarios**:

1. **Given** the opt-in card, **When** the member taps **Roast me**, **Then** the choice is saved on the phone and their
   roast cards follow, "Roast 1 of N".
2. **Given** a roast card, **When** they tap **Turn off roasts**, **Then** roasts are hidden at once, the choice is saved,
   and the next card is the share card.
3. **Given** a member who chose roasts earlier, **When** they open Wrapped again, **Then** the opt-in card is skipped and
   the roasts show (they can still turn them off).
4. **Given** none of the roast rules fire, **Then** one card shows: "We looked hard. Nothing to roast. Annoyingly
   consistent." It has no **Share this roast** button.
5. **Given** any roast, **Then** its text never mentions body, weight, appearance, food, calories, steps, health or
   another member.
6. **Given** a member who skipped or turned roasts off, **When** they open Wrapped again, **Then** the opt-in card
   doesn't show, no roast cards show, and the share card has a small **Turn roasts on** link. **When** they tap it,
   **Then** the choice is saved as on and their roast cards show ("Roast 1 of N"), then the share card again, now with
   the "A roast" chip.

---

### User Story 3 - Share to Stories (Priority: P2)

The last card previews a 9:16 image and has **Share to Stories**. The image shows the member's own race place, workout
days, an anonymous race line and, if roasts are on, one roast.

**Why this priority**: Sharing is how Wrapped spreads; the share sheet and image drawing already exist (feature 016).

**Independent Test**: Tap **Share to Stories** on iPhone Safari and Android Chrome: the native share sheet opens with a
1080×1920 JPEG named `squadfit-wrapped-2026.jpg`. On a browser without file sharing, the image downloads.

**Acceptance Scenarios**:

1. **Given** the share card, **When** the member toggles the chips "Race place", "Workout days" and "A roast", **Then**
   the preview updates and the image leaves that part out.
2. **Given** roasts are off, or no roast fired, **Then** the "A roast" chip is not shown and the image has no roast.
3. **Given** a roast card, **When** the member taps **Share this roast**, **Then** they land on the share card with that
   roast selected.
4. **Given** any share image, **Then** it carries no other member's name, avatar or number.

---

### User Story 4 - Find it (Priority: P1)

From 30 Dec to 31 Jan, a "Your 2026 Wrapped is here" card sits first on `/squad` and opens `/wrapped`. Once the member
has opened it, it folds to a one-line "Replay your 2026 Wrapped" row so the league is back near the top. Until then, the
Workouts squad strip also carries a "Your 2026 Wrapped is here" line, because most members land on the Gym tab.

**Why this priority**: Without a way in, nobody sees the rest; it also gates the whole feature to its dates.

**Independent Test**: Set the clock to 29 Dec, 30 Dec and 1 Feb (squad timezone) and check the `/squad` card and
`/wrapped` for a member and for an admin.

**Acceptance Scenarios**:

1. **Given** it's before 30 Dec in the squad timezone, **Then** `/wrapped` returns 404 and no card shows, except that
   admins can open `/wrapped?preview=1`.
2. **Given** it's after 31 Jan, **Then** the card is gone and `/wrapped` returns 404 (admin preview still works).
3. **Given** the member closes Wrapped (✕), **Then** they return to `/squad`.
4. **Given** the member has opened Wrapped once on this phone, **When** they open `/squad` again, **Then** the card is
   a one-line "Replay your 2026 Wrapped" row, still first, and tapping it opens `/wrapped`.
5. **Given** Wrapped is open and the member hasn't opened it on this phone, **When** they open Workouts (either tab,
   today), **Then** the squad strip shows "Your 2026 Wrapped is here", which opens `/wrapped`; after they've opened
   Wrapped the line is gone.

### Edge Cases

- **Member hidden from the leaderboard**: not in anyone's race. They can open Wrapped: the race shows the visible
  members, and "Your race" is replaced by "You're hidden from the squad board, so you're not in the race. You trained
  N days." The final caption has no "You finish…" part. Roasts and share work as usual (the share image shows no place
  and no race line).
- **Member with 0 workout days in the period**: not a runner. They see the cover, the race (without a "You" lane) and a
  card "Your Wrapped starts with your first workout". No roasts and no share card.
- **Fewer than 2 runners**: no race cards; Wrapped shows "Your race" as your own totals only.
- **More than 8 runners**: show 8 lanes: the top 8; if you're not among them, the top 7 plus you (labelled with your
  place). The scale and the finish line still use the true maximum.
- **Late joiner**: starts at 0 in the weeks before their first workout.
- **Members in other timezones**: each member's weeks are their own local Mon–Sun weeks (as the league).
- **Edits after 27 Dec**: days inside the period can still change within the edit window; Wrapped is computed on each
  read, so it shows the latest truth.
- **Exercises that are retired, catalog or own**: leg and chest/back days use the muscle map's group fallback, as the
  muscle heatmap does (feature 018).
- **A member changes visibility during the window**: computed on read, so they join or leave everyone's race on the
  next open.
- **Reduced motion**: the race shows each week as a still frame (no sliding); the scrubber and captions work the same.
- **Offline / API error**: the app's error screen, with "Try again".

## Requirements *(mandatory)*

### Functional Requirements

**Period and availability**

- **FR-001**: The period is whole weeks, Monday to Sunday, from the Monday of the earliest first-workout date among
  members visible on the leaderboard, up to **2026-12-27**. Week labels use the same Mondays for everyone
  ("Week 4 · Dec 7–13"). A hidden member's dates never move the start. If no visible member has trained, the period
  starts at the caller's own first workout week.
- **FR-002**: Wrapped is open from 2026-12-30 00:00 to 2027-01-31 23:59 in the squad timezone. The dates are one
  constant, so it opens and closes by itself without a deploy. For testing, the **dev stage only** may move the opening
  date earlier; production always uses the constant and can't be overridden.
- **FR-003**: Admins may open it at any time with `?preview=1`; preview is refused for everyone else.
- **FR-004**: While open, `/squad` shows the Wrapped card first. Until the member has opened Wrapped on this phone it is
  a full card ("Your 2026 Wrapped is here"); afterwards it is a one-line "Replay your 2026 Wrapped" row in the same
  place. The "opened" flag is kept on the phone only, per member; nothing is stored on the server. An admin's
  preview outside the window (`?preview=1`) doesn't count as opening it.
- **FR-005**: While open and until the member has opened Wrapped on this phone, the Workouts squad strip (both tabs,
  today only, folded or open) shows a "Your 2026 Wrapped is here" line that opens `/wrapped`, in place of the folded
  summary text so the strip never changes height under the gym list. The strip shows for this
  line even when it has nothing else to show. If the strip itself can't load, nothing replaces it; the `/squad` card
  remains the way in.
- **FR-006**: While open, arriving on a Workouts screen (either tab, today) opens `/wrapped` by itself, once per phone
  and member, unless they already opened it there. Only what the screen was loaded with counts: never the refresh after a
  save, the strip's polling, or a link to one exercise (`?open=`). The phone remembers it before moving, so a story that
  fails to load can't send them away again, and it never happens where the phone can't remember it. ✕ and Escape return
  to the Workouts tab. A story that opened this way counts as opened only once the member moves past its cover. One
  constant (`autoOpen`) switches it off.

**Ghost race**

- **FR-010**: Runners are members visible on the leaderboard with ≥ 1 workout day in the period.
- **FR-011**: A runner's value for a week is their number of workout days in that week (0 if none); the race shows the
  running total.
- **FR-012**: Places use competition rank on the running total (1, 1, 3: ties share a place); ties are ordered by name
  for display only.
- **FR-013**: The leader each week is every runner with the highest running total that week. A **lead change** is a
  week after week 1 whose leader set differs from the previous week's and has exactly one member. Week 1 is never a
  lead change.
- **FR-014**: Lanes: "You" first (when you are a runner), then the others in final finishing order. Lane track from 0
  to the largest final total (finish line); gridlines every 5 days.
- **FR-015**: Each week has one caption, chosen by this priority (first that applies):
  1. Week 1: "<Leader> flies off the line with N days." (tie: "<A> and <B> share the lead after week 1.")
  2. Final week: "<Winner> wins with N days. You finish <place>, D behind." (you won: "You win with N days, D ahead of
     <2nd>." Tie for the win: "<A> and <B> share the win with N days." Viewer not a runner: the first sentence only.)
  3. Lead change: "<New leader> takes the lead in week N." (add "and never gives it back" when they are the sole
     leader in every later week.)
  4. Same single leader: "<Leader> holds on." plus, if 2+ others are tied for second, ", with <names> tied right behind"
     (max 3 names, else "the pack").
  5. Someone's best week (the most days any runner had in one week, ≥ 5): "<Name>'s best week yet: N days."
  6. Otherwise (the lead is shared): "<A> and <B> share the lead." (3+: "<A>, <B> and N others share the lead.")

  Names are display names, and "You" for the viewer with matching verb forms ("You take the lead in week 4.",
  "You hold on."). All wording lives in the app's single wording file with the rest of the squad copy.
- **FR-016**: "Your race" shows place of N, total, and the gap line: behind the runner(s) at the next higher total
  ("3 days behind Swathi"; two names at most, else "N others"), or "You won by D", or "Tied for the win". Line chart:
  your place each week (1st at top). "Who led each week": one avatar per week (several small ones if tied). "Comeback of
  the race": the runner who climbed the most places from week 1 to the final week, shown only when the climb is ≥ 2
  places; a tie goes to the better final place, then by name.

**Roast mode**

- **FR-020**: The caller gets their own roasts only. Each roast is a rule id with its figures; all text comes from the
  wording file by id.
- **FR-021**: Roast rules, computed over the period from the caller's own **counted sets** (ticked, reps ≥ 1, as the
  muscle map counts them) and workout days. Show at most 3, in this priority, only those that fire:

  | id | Fires when | Big number / unit | Line |
  |---|---|---|---|
  | `leg-day` | leg days ≤ ⅓ of chest/back days and chest/back days ≥ 6. A leg day has a counted set whose primary muscles include quads, hamstrings, glutes or calves; a chest/back day has one whose primary muscles include chest, lats or upper back (a day can be both). | "4" / "leg days in N weeks", sub "vs 19 chest and back days" | "Your legs have filed a missing person report." |
  | `missing-weekday` | one weekday has 0 workout days while 2+ other weekdays have ≥ 3, and the member trained in ≥ 4 weeks. Several empty weekdays: Sunday first, then Saturday, then Monday→Friday. | "0" / "Sunday workouts", sub = the two busiest weekdays "Saturday: 6 · Monday: 5" | "Sunday is a myth you have only heard about." (weekday substituted) |
  | `unticked` | ≥ 5 saved sets left unticked on days older than the edit window | "17" / "sets left unticked", sub "across N workouts" (distinct days) | "They're still at the gym, waiting for you to come back." |
  | `one-love` | one exercise on ≥ 60% of gym days (days with a counted strength set) and on ≥ 8 days | "14 of 18" / "gym days had bench press", sub "next: lat pulldown, 5" (no sub when there is no second) | "Bench press would like some space." |
  | `night-owl` | the latest counted set's local time falls between 22:30 and 03:59; "latest" runs on a day that starts at 04:00, so 00:15 is later than 23:50 | "11:48 PM" / "your latest set" | "The gym lights were off. You were not." |
  | `ghost-week` | a week with 0 workout days between two weeks with workouts (the earliest such week) | "0" / "workouts, week of Dec 7" | "Witness protection, or just December?" |

- **FR-022**: Each card shows "Based on: …" (what was counted and the period) so the number can be checked. Night owl
  says it uses sets with a saved time.
- **FR-023**: Roast text MUST NOT reference body, weight, appearance, food, calories, steps, health or other members.
  New roasts are added only as a new id + rule + wording; no free text, no AI.
- **FR-024**: The choice is kept on the phone per member (on | off). **Roast me** saves on; **Skip** and **Turn off
  roasts** save off. The opt-in card shows only while no choice is saved; "off" sticks and is never asked again.
  **Turn off roasts** is on every roast card. While roasts aren't on, the share card (the end of Wrapped) shows a small
  **Turn roasts on** link: it saves on and shows the roast cards ("Roast 1 of N", or "nothing to roast"), which lead
  back to the share card.

**Story player**

- **FR-030**: Cards in order: Cover → Ghost race → Your race → Roast opt-in (only while no choice is saved) →
  Roast 1..N (only while roasts are on) → Share. Progress segments at the top, one per card; tap the right 2/3 for next, the left 1/3 for back; ✕ closes.
  Taps on a card's own controls (pause, scrubber, chips, buttons) never change cards. Arrow keys move between cards
  and Escape closes. No card advances by itself; on the race card the member taps on after it finishes.
- **FR-031**: The cover reads "Your squad's 2026, replayed.", "N weeks of SquadFit, <first Monday> to Dec 27." and
  "Inside: Ghost race · Roast mode (if you dare)", with the app's own logo.
- **FR-032**: Wrapped always uses the dark theme (as the share card does), whatever the OS mode, and is full screen
  (no app header or bottom tab bar). Display numbers use the app font at its heaviest weight (bold, 700) at 64–112 px.
  Turmeric marks "You", the leader's crown and the big numbers; other runners are neutral (grey avatars and trails).
  No gradients or glows.
- **FR-033**: Phone first: every card fits 360×780 without scrolling (Safari toolbar showing on iPhone); tap targets
  ≥ 44 px; buttons in the bottom third.
- **FR-034**: The race animation needs no new library and stays smooth on a mid-range phone.

**Share**

- **FR-040**: The image is drawn on the phone (1080×1920, nothing important in the top 250 px and bottom 340 px, JPEG,
  `squadfit-wrapped-2026.jpg`) and shared through the existing share flow (native share with a file; cancelling shows
  no message; otherwise download + hint).
- **FR-041**: The image contains only the viewer's own figures: race place "2nd of 5 in my squad", total workout days,
  "N weeks · N lead changes", optionally one roast (big number + line), and the site name. No other member's name,
  avatar or number. The race line shows the viewer in turmeric and every other runner as an unnamed grey dot, spaced
  evenly by finishing place (1st at the finish end, last at the start); runners tied on a place share one spot. Dot
  positions never depend on anyone's total.

**Data and privacy**

- **FR-050**: Wrapped is computed when requested from data the app already stores: no new stored data, backfill or
  scheduled job.
- **FR-051**: For other members, Wrapped carries only display name, avatar, weekly workout-day counts, place and total,
  and only for members visible on the leaderboard: never timezone, username, calories, body weight, kg or volume.
  Roasts and their figures are the caller's own only.
- **FR-052**: Never log names, workout days, roasts or entries.

### Key Entities

- **Wrapped period**: the list of Mon–Sun weeks covered (start Monday to 27 Dec) and the open window.
- **Runner**: a visible member with weekly workout-day counts for the period, a final place and total.
- **Race week**: per week, every runner's running total and place, the leader set, whether it was a lead change, and
  its caption.
- **Your race**: the viewer's place, total, gap line, place per week, leader per week and the comeback (if any).
- **Roast**: a rule id with its big number and figures, for the caller only.
- **Roast choice**: on | off | unset, on the phone, per member.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Live for every member on 30 Dec 2026, 00:00 squad time, with no deploy that day.
- **SC-002**: Race totals match each member's workout days in the period exactly (spot-check 3 members against their
  profiles).
- **SC-003**: Every card fits on a 360×780 screen without scrolling, and the race plays smoothly on iPhone Safari and the
  Galaxy S25.
- **SC-004**: The first card shows in under 2 s on 4G.
- **SC-005**: No roast or share image ever shows another member's name, avatar or number, or anything about body,
  weight or food.
- **SC-006**: A member can go from the `/squad` card to a shared image in under 1 minute.

## Assumptions

- The squad is small (under 20 members); computing on read is cheap.
- History starts in mid-November 2026 and the edit window stops anyone logging older days, so the race covers about
  6 weeks (16 Nov–27 Dec if the first workout was that week; 2026-12-27 is a Sunday).
- A counted set (ticked, reps ≥ 1) is the same rule the muscle heatmap and feature 025 use; unticked sets count for
  nothing except the `unticked` roast.
- Night owl reads set times in the member's current timezone; only sets saved since feature 031 carry a time, older
  sets are skipped.
- "Older than the edit window" for `unticked` is relative to the day Wrapped is opened (on 30 Dec every day in the
  period qualifies).
- The app font (Plex Sans) comes up to bold (700); the mockups' 800–900 weights aren't available, so the big numbers use
  700. The heavier weight is loaded for Wrapped and the share image.
- Feature 036 removed the seasonal touches (snow, lights), so there is nothing to hide on the Wrapped screens.
- The `/squad` card shows to nobody outside the window; admins reach the preview by URL.
- The share flow and image drawing from feature 016 are reused.
- No constitution change is needed: the share image spaces other runners by place only (see Constitution check).

## Out of scope

Squad-wide roasts of other members, AI-written text, kg or volume races, food stats, a squad podium or awards, Wrapped
for other years, push notifications, the "Squad names" share chip.

## Mockup differences

- The mockups use sample names and numbers ("SAMPLE DATA" chip): drop the chip and use real data.
- Mockups use Inter at 800–900; the app uses Plex Sans at 700 (FR-032).
- The header mark is the app's own logo, not the mockup's "S" square.
- The cover's "Six weeks…" text comes from the real number of weeks and the period's own dates ("N weeks of SquadFit,
  Nov 16 to Dec 27"), not "from your first logged set".
- Roast 2's "Saturday: 9" is sample data: with 6–7 weeks no weekday can pass 7.
- Captions follow FR-015, not the mockup wording (e.g. week 3's "back-to-back 5-day weeks").
- The share card mockup shows a "Squad names" chip: **don't build it** (FR-041).
- The share card gains a small **Turn roasts on** link while roasts aren't on (FR-024); the mockup doesn't show it.
- The share card mockup places other runners' dots by their totals; space them evenly by finishing place instead
  (FR-041).
- Lanes in the mockups show 5 runners; follow FR-014 for more.

## Planning input (owner decisions, for `/speckit-plan`)

Kept from the owner's draft so the plan can use them; these are implementation choices, not requirements. Where
`/speckit-plan` changed one, the bullet says so; [plan.md](plan.md) and [research.md](research.md) are the
current design.

**Data available** (checked against `main` at 3fe09a2 on 2026-12-18)

| Need | Source | Exists? |
|---|---|---|
| Workout days per member per week | `USER#<sub>/SQUADSTATS.weeks[<Monday>].days` (member-local weeks, `weekStart`) | Yes |
| Who is in the race | Members visible on the leaderboard (`leaderboardVisible`), same gate as the league | Yes |
| First workout | `SQUADSTATS.firstWorkoutDate` | Yes |
| Names, avatars | Same as league rows (`SquadMemberSchema`) | Yes |
| Leg days, chest/back days | Caller's gym entries `USER#<sub>/ENTRY#<date>#<exerciseId>` + `musclesFor` / `GROUP_FALLBACK` (`domain/muscle-map.ts`) | Yes |
| Workouts by weekday | Caller's workout entry dates (`isWorkoutEntry`, `domain/squad.ts`) | Yes |
| Unticked sets | Caller's gym entries, sets with `completed: false` | Yes |
| Latest set time | Ticked sets' `doneAt` (only on sets saved since feature 031; older sets have none) | Partly |
| Favourite exercise | Caller's gym entries | Yes |
| Places | `rankRows` (`domain/squad.ts`, competition rank) | Yes |

**API (owner draft)**

- `GET /squad/wrapped` (Cognito), served by the existing `squad-raids` function (dispatch on `routeKey`, `.also(...)`,
  +1 CloudFormation resource; Api stack budget 398 of 500). 404 `NOT_OPEN` outside the window unless an admin sends
  `preview=1`. *Plan: a dev-stage-only `WRAPPED_OPENS_ON` env var on `squad-raids` moves the opening date for testing;
  prod never has it (research R3).*
- Response `WrappedSchema` (strict, `contracts/wrapped.ts`):
  `{ year, period: { start, end, weeks: [{ start, end }] }, race: { runners: [{ userId, displayName, avatarUrl, isYou, weekly: number[], place, total }], leadChanges } | null, you: { inRace, hidden, total, place | null }, roasts: [{ id, stat, figures }] }`.
  Running totals, leaders, captions and "Your race" are derived in the browser from `weekly` with the shared pure
  functions, so server and client never disagree (the server's `place`/`total`/`leadChanges` are the authority; a test
  checks the shared function's final week equals them). *Plan: roasts are a strict union on `id` with typed figures
  instead of `{ stat, figures }`, plus a `preview` flag (research R6, [contracts/api.md](contracts/api.md)).*
- Runners come from the `SQUADSTATS` reads the league already does (one item per member). Roasts read the caller's own
  entries for the period (one query on `USER#<sub>` `ENTRY#` between the dates).
- Roast choice key: `localStorage` `sf:wrapped:roast:v1:<username>` = `on` | `off`.

**Code map (owner draft)**

- `packages/shared/src/domain/wrapped.ts` (new, pure, test first): `WRAPPED_2026`, `wrappedPeriod`, `isWrappedOpen`,
  `buildRace` (running totals, places, leaders, lead changes), `raceCaptions`, `yourRace`, `roastFacts` / `pickRoasts`.
  Reuse `weekStart`, `isWorkoutEntry`, `rankRows`, `musclesFor`.
- `packages/shared/src/contracts/wrapped.ts` (new): `WrappedSchema`.
- `services/api/src/handlers/squad-wrapped-get.ts` (new), dispatched from `squad-raids.ts`; route in
  `infra/lib/api-stack.ts` with `.also(...)` on the squad-raids route.
- `apps/web/src/app/(app)/wrapped/page.tsx` + `components/wrapped/*` (story player, race, your race, roast, share).
  *Plan: `app/wrapped/` as its own segment, outside `(app)`, so it is full screen (research R7).*
- `apps/web/src/lib/plain.ts`: `WRAPPED_COPY` (all text). `lib/share-render.ts`: `drawWrapped` (load Plex Sans 700
  before drawing, like the existing share card).
- Fonts: add weight 700 to the Plex Sans `next/font` declaration in `app/layout.tsx` (or a Wrapped-only declaration).
- `/squad` page: `WrappedCard` first while open (full card, or the one-line replay row once the phone has the
  opened flag, e.g. `localStorage` `sf:wrapped:seen:v1:<username>`).
- `components/squad-strip.tsx`: the "Your 2026 Wrapped is here" line while open and unseen (same flag); the strip's
  "nothing to show" early return must let it through. *Plan: the web never gets the squad timezone, so the strip and
  `/squad` read a new `wrappedOpen` flag on `GET /squad/pulse` (research R4).*
- CLAUDE.md: add a "SquadFit Wrapped (feature 038)" section.

**Delivery plan (target 30 Dec)**

| Date | Step |
|---|---|
| Dec 19 | `/speckit-clarify`, `/speckit-plan` |
| Dec 20–22 | `domain/wrapped.ts` + tests, contract, handler, route |
| Dec 23–26 | `/wrapped` story player, race, your race, roasts, share image |
| Dec 27 | `/squad` card, preview with `?preview=1`, CLAUDE.md |
| Dec 28 | Deploy; admin test on iPhone and S25 with real data (prod, `?preview=1`); entry points on dev (open-date override) |
| Dec 29 | Fixes; check copy against real numbers |
| Dec 30 | Opens by itself at 00:00 squad time (date gate, no deploy needed); quick live check on a phone just after midnight |
