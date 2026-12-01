# Feature Specification: Squad on the Workouts Screen

**Feature Branch**: `023-squad-workouts-strip`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "SquadFit — Squad on the Workouts screen (Dec 1, 2026). Put the squad on the Workouts landing screen so each log feels like a move in a shared game: (1) a squad strip under the date strip showing who trained today plus the live raid's progress and today's pace; (3) a 'training now' signal when a squadmate logged in the last 45 minutes; (4) the raid bar split by member with a contribution breakdown. Goal: more members log at least 3 days a week, and more raids finish. Not in scope: changing the landing route, new scoring or points, push notifications, Hall of Fame changes."

## Context: what already exists

- **Workouts screen (features 002, 006, 007).** Gym is the default tab (Gym | Activities), with the day navigation, the 7-day strip and the AI coach Pulse bar under it. Members can edit today and the 2 previous days.
- **Today's workouts (features 011, 013).** `/squad/today` already shows every visible member's workouts for a day, so "who trained today" is information members can already see.
- **Squad raid (feature 021).** An admin sets a squad volume target (weight × reps) between two instants in the squad's timezone. Only ticked strength sets with reps ≥ 1 count; sets held for "Looks right" don't count; a per-member cap applies. The raid card on `/squad` shows a split bar (only while the raid's "Show contributors" is on) with one segment per visible contributor **in the order they first contributed**, hidden or departed members merged into one unnamed "Others" share, and the line "You: x kg · y% of the squad".
- **Hidden members.** A member can hide from the leaderboard; hidden members are excluded from what others see and never named (constitution VI).
- **One squad** ("global"). Members don't join or leave it; "left" means hidden or account removed.
- **Volume bug.** The raid already counts only ticked sets. The *day volume* stored on a gym entry (shown on the Gym tab, in the coach's gym volume metric and in the AI history) still adds every set, ticked or not: e.g. Leg Extension on 26 Nov, 0 of 6 sets ticked, shows 3,375 kg.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See today's squad on the Workouts screen (Priority: P1)

Ravi opens SquadFit and lands on Workouts. Under the date strip he sees a row of squad avatars, himself first, with filled rings for those who've trained today and grey for those who haven't, and "3 of 5 trained today" on the right. He taps Asha's avatar and lands on today's workouts, scrolled to Asha.

**Why this priority**: This is the main change. Seeing the squad every time you open the app is what turns a private log into a shared one.

**Independent Test**: With three accounts, log a ticked set on one, then open Workouts on another and check the order, rings, count line and taps.

**Acceptance Scenarios**:

1. **Given** the selected date is today, **When** Workouts loads, **Then** the strip shows one avatar per member visible to the viewer: the viewer first, then members training now, then members who trained today (most recent first), then members who haven't trained yet; at most 6 avatars, then "+N".
2. **Given** a member has a ticked gym set or an activity logged for today in their own timezone, **Then** their ring is filled; otherwise it is grey.
3. **Given** 3 of 5 visible members (viewer included) trained today, **Then** the text reads "3 of 5 trained today"; when all have, "Whole squad trained today".
4. **Given** the viewer taps an avatar, **Then** they land on today's workouts scrolled to that member; tapping the text opens `/squad`.
5. **Given** the viewer selects a past date, **Then** the strip is not shown and the screen looks as it does today.
6. **Given** the viewer is the only visible member, **Then** the avatar row is hidden (the raid bar, if any, still shows).
7. **Given** the viewer is hidden from the leaderboard, **Then** they still see the strip, and they appear in it only for themselves.

---

### User Story 2 - Raid pace on the Workouts screen (Priority: P1)

While a raid is live, the strip shows a second block: "120 Ton Fortnight", a segmented bar and "6.5 / 120 t", then "Today 6.5 / 8 t · 15 days left". Ravi saves a set; the bar grows with a short "+1,620 kg" label and his ring fills. Once the squad has done today's share, the line reads "Today's share done" in the accent colour.

**Why this priority**: The raid is what makes the squad share a goal. Showing the daily pace where people log is what gets raids finished.

**Independent Test**: Create a live raid, log ticked sets on two accounts and check the totals, today's target, the after-save animation and the "done" state.

**Acceptance Scenarios**:

1. **Given** a live raid, **Then** the strip shows the raid name, a segmented bar and "counted / target" in tonnes (1 decimal).
2. **Given** a target of 120 t, 6.5 t counted before today, 0 today, and 15 raid days left including today, **Then** today's target is (120 − 6.5) ÷ 15 = 7.6 t, and line 2 reads "Today 0 / 7.6 t · 15 days left".
3. **Given** the squad's counted kg today reaches today's target, **Then** line 2 reads "Today's share done" in the accent colour.
4. **Given** no raid is live (draft, scheduled, finished or cancelled), **Then** the raid block is hidden, with no empty state.
5. **Given** the viewer taps the raid block, **Then** they land on the raid card on `/squad`.
6. **Given** the viewer saves a ticked set that adds counted kg, **Then** the strip refreshes right away, their ring fills (if it wasn't) and the bar grows with "+x kg".

---

### User Story 3 - Training now (Priority: P2)

Asha ticks a set at the gym. For the next 45 minutes, other members see her avatar with a pulsing ring and the line "Asha is training now" (Asha opted in from the one-time prompt after her first ticked set). Tapping it opens her workouts for today.

**Why this priority**: A live signal is the strongest nudge to train, but it shares more about a member than anything else in the app, so it ships last and behind a setting.

**Independent Test**: Tick a set on one account, check the line on another within 45 minutes, and check that it disappears after 45 minutes, for backfills and when the setting is off.

**Acceptance Scenarios**:

1. **Given** Asha ticked a gym set or added an activity for *today* (her timezone) less than 45 minutes ago, **Then** other members see her as training now: pulsing ring and a line under the avatar row.
2. **Given** one, two, or three or more members are training now, **Then** the line reads "Asha is training now", "Asha and Nikhil are training now" or "Asha +2 are training now".
3. **Given** the viewer is training now, **Then** they are never named in the line.
4. **Given** Asha logs a set for yesterday, edits reps, or unticks a set, **Then** her 45-minute window does not start or restart.
5. **Given** 45 minutes pass with no new ticked set or activity, **Then** Asha is no longer training now (she still shows as trained today).
6. **Given** Asha has "Show squad when I'm training" off (the default), **Then** she never appears as training now, but still as trained today.
7. **Given** Asha is hidden from the leaderboard, **Then** nobody else sees her in the strip at all.

---

### User Story 4 - Raid contribution breakdown (Priority: P2)

On `/squad`, the raid card replaces "You: x kg · y% of the squad" with a list of contributors (name, counted kg, kg today) under the split bar, and below it a neutral count such as "3 members still to contribute".

**Why this priority**: Shows who is carrying the raid and invites the rest in. It depends on the raid card already existing and must stay within the squad's privacy rules.

**Independent Test**: In a live raid with "Show contributors" on, log ticked sets on two of four visible accounts and check the list, the "still to contribute" line, the bar on both screens, and that a hidden member is never named.

**Acceptance Scenarios**:

1. **Given** "Show contributors" is on, **Then** the raid card lists each visible contributor with counted kg (after cap) and kg counted today, in the order they first contributed (the same order as the bar segments), with no rank number and no share %; the viewer's row reads "(you)".
2. **Given** some members have counted 0 kg, **Then** the card shows a count only, e.g. "3 members still to contribute" (visible members only, never names), and nothing when everyone has contributed.
3. **Given** hidden or removed members contributed, **Then** their kg stays in the total and shows as one unnamed "Others" share; they are never named or listed.
4. **Given** the strip on Workouts, **Then** it uses the same segmented bar, shorter, with each visible segment at least 4 px wide.
5. **Given** "Show contributors" is off, **Then** neither screen splits the bar or lists members; the viewer sees only their own kg.
6. **Given** a row is tapped, **Then** it opens that member's profile (their workout days carry the raid days).

---

### User Story 5 - Day volume counts only ticked sets (Priority: P1, ships first)

Ravi logs Leg Extension with 6 sets and ticks none. The Gym tab, the coach's gym volume and the AI history show 0 kg for it, not 3,375 kg.

**Why this priority**: The strip and the breakdown show volume next to the raid; numbers that disagree would make both untrustworthy.

**Independent Test**: Save an exercise with some sets unticked and check the volume shown on the Gym tab, in the coach metrics and in the MCP history.

**Acceptance Scenarios**:

1. **Given** an exercise with 6 sets of which 2 are ticked, **When** it is saved, **Then** its volume is the sum of weight × reps of the 2 ticked sets.
2. **Given** existing entries saved before the fix, **When** the one-off backfill runs, **Then** their stored volume is recomputed from ticked sets only; raid totals are unchanged (they already counted ticked sets).
3. **Given** any save, **Then** minutes and calories keep counting every set (feature 006 rule, unchanged).

### Edge Cases

- Members in different timezones: "trained today" and "training now" use each member's own today; the raid's days and "days left" use the squad timezone.
- The last raid day: today's target = what's left; once the raid's end has passed, the block disappears (the card on `/squad` shows the result).
- The raid target is already reached: line 2 reads "Today's share done"; no negative targets.
- The member cap: the bar and lists use counted kg (after cap), so a capped member's "+x kg" after a save can be 0, and then no label shows.
- A set held for "Looks right" adds nothing until confirmed; confirming counts it, but does not start "training now".
- The viewer's own save: the strip reflects it on the very next refresh, never a stale cached copy.
- The tab is in the background: no polling; it refreshes when visible again.
- A member deletes their only ticked set of the day: they drop back to "not yet" on the next refresh.
- More than 6 members: "+N" counts only members not shown; tapping it opens `/squad/today`.

## Clarifications

### Session 2026-12-01

- Q: Contributor list order? → A: First-contributed order (same as the bar), no rank, no per-member share %. The raid is a team goal ("Nobody carries it alone"); ranking by total kg rewards the heaviest lifters and puts off lighter ones. Competition stays in the Hall of Fame.
- Q: How are non-contributors shown? → A: A count only ("3 members still to contribute"), never names; the avatar rings already show who hasn't trained today.
- Q: Default for "Show squad when I'm training"? → A: Off, opt-in like the other sharing settings, with a one-time prompt after the member's first ticked set ("Let your squad see when you're training?").

## Requirements *(mandatory)*

### Functional Requirements

**Squad strip**

- **FR-001**: The Workouts screen (both Gym and Activities tabs) MUST show a squad strip under the date navigation and above the coach Pulse bar only when the selected date is the viewer's today.
- **FR-002**: The strip MUST list members visible to the viewer (never members hidden from the leaderboard, other than the viewer themselves), ordered: viewer, training now, trained today (most recent qualifying save first), not yet; at most 6 avatars plus "+N".
- **FR-003**: "Trained today" MUST use the existing workout-day rule (gym strength with a ticked set, gym cardio, or any activity entry) on the member's own local date.
- **FR-004**: The strip MUST show "N of M trained today" or "Whole squad trained today", where M counts the members shown in the strip (viewer included).
- **FR-005**: Tapping an avatar MUST open today's workouts scrolled to that member; tapping the text MUST open `/squad`; tapping the raid block MUST open the raid card on `/squad`.
- **FR-006**: The avatar row MUST be hidden when the viewer is the only member shown.
- **FR-007**: The strip MUST load with the page, refresh right after any save on this screen, and refresh every 60 seconds while the tab is visible (not while hidden).
- **FR-008**: After the viewer's own save, the strip MUST show that save (never a cached copy older than it), fill the viewer's ring if newly trained, and grow the bar with a short "+x kg" label when counted kg increased. Motion follows the theme rules (colour and width, no scale or glow) and respects reduced motion.

**Raid pace**

- **FR-009**: When a raid is live, the strip MUST show its name, the segmented bar, and counted / target in tonnes; otherwise the raid block MUST be hidden.
- **FR-010**: Today's target MUST be max(0, target − counted before today) ÷ raid days left including today, with days counted in the squad timezone, computed on the server on every read.
- **FR-011**: Line 2 MUST read "Today x / y t · N days left", or "Today's share done" in the accent colour once today's counted kg ≥ today's target.

**Training now**

- **FR-012**: A member MUST count as training now for 45 minutes (one server constant) after their latest *qualifying save*: a gym set newly ticked, a gym cardio entry or an activity added, for the member's own today. Edits, unticks, deletes and saves for past dates MUST NOT start or restart the window.
- **FR-013**: The system MUST record when each set was first ticked and each member's latest qualifying save time.
- **FR-014**: Training now MUST appear as a pulsing ring (respecting reduced motion) and one line ("X is training now", "X and Y are training now", "X +N are training now"), never naming the viewer; tapping the line opens the first named member's workouts for today.
- **FR-015**: A new member setting "Show squad when I'm training" MUST control it, **off by default**. When off, the member is never shown as training now to anyone, but still counts as trained today.
- **FR-016**: Saves through the AI agent (MCP) count as qualifying saves under the same rules.
- **FR-016a**: The first time a member makes a qualifying save while the setting is off and they have never answered, the Workouts screen MUST show a one-time prompt "Let your squad see when you're training?" (Turn on | Not now). Either answer is remembered on the profile and the prompt never shows again; the setting stays editable in Settings. Saying yes makes the current window visible at once.

**Contribution breakdown**

- **FR-017**: While "Show contributors" is on, the raid card on `/squad` MUST replace the "You: …" line with a contributor list (member, counted kg after cap, kg today) and the viewer's row marked "(you)", in first-contributed order, never sorted, ranked or shown as a share % per member (the viewer's own % may stay, as today).
- **FR-018**: Non-contributing members MUST appear only as a count of visible members with 0 counted kg ("N members still to contribute", singular for 1, hidden when 0); hidden members are never counted or named.
- **FR-019**: Hidden and removed members' kg MUST stay in the total as one unnamed "Others" share (existing rule; replaces the source's "Former member" row).
- **FR-020**: The strip and the card MUST use the same segmented bar; each visible segment MUST be at least 4 px wide; the viewer's segment is outlined.
- **FR-021**: When "Show contributors" is off, neither screen MAY split the bar or name members.

**Volume fix**

- **FR-022**: Stored gym entry volume MUST sum weight × reps of ticked sets only; minutes and calories are unchanged.
- **FR-023**: A one-off, re-runnable operator backfill MUST recompute stored volume for existing entries.

**Privacy and data**

- **FR-024**: Squad pulse responses MUST carry only display name, avatar, isYou, trained today, training now, and raid figures, with members already in strip order; the latest qualifying save time is used only for that order and is never returned; never calories, body weight, targets, timezone or username.
- **FR-025**: The constitution (principle VI) MUST be amended (MINOR) before implementation to allow: the opt-in training now signal, the strip's trained-today status, and the raid contributor list (counted kg and kg today, first-contributed order, unranked) with an unnamed non-contributor count.
- **FR-026**: No logging of saves, sets, weights, names or training times.

### Key Entities

- **Squad pulse**: per-viewer snapshot for today: members (display name, avatar, isYou, trainedToday, trainingNow, last qualifying save time) and, if live, the raid (name, target, counted, counted today, today's target, days left, split).
- **Set ticked time**: when a set was first ticked; kept while it stays ticked, cleared when unticked.
- **Member last qualifying save**: time and local date of the member's latest qualifying save.
- **Training visibility setting**: member profile flag "Show squad when I'm training" (default off) and whether the one-time prompt was answered.
- **Raid contribution (existing)**: gains counted kg today (squad-timezone day).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Share of active members logging at least 3 workout days a week rises over the 4 weeks after launch compared with the 4 weeks before.
- **SC-002**: Raids won ÷ raids started rises over the same comparison.
- **SC-003**: Members tap the strip (avatar, text, raid or training line) at least once a week on average.
- **SC-004**: After a save, the viewer sees their own change in the strip within 2 seconds.
- **SC-005**: Other members see a save within about 60 seconds while the screen is open.
- **SC-006**: Zero cases of a hidden member, or a member with the setting off, appearing as training now (verified by tests).
- **SC-007**: Every gym volume shown in the app equals the sum of ticked sets after the backfill.

## Assumptions

- "Squad" is the single global squad; members shown are those visible on the leaderboard plus the viewer.
- Avatar "colour" from the source uses the existing raid shades (`--raid-1..3` cycling), not new per-member colours.
- The raid "today" and "days left" use the squad timezone (feature 021), not the creator's timezone as the source says.
- "Opens that member's raid entries" is the member's profile; there is no separate raid entries page.
- "Members who join mid-raid show from their join date" needs nothing new: a member contributes once they tick sets.
- The 30-second cache per squad is a plan-level choice; the requirement is FR-008 (own saves never stale) and SC-005.
- The pulse endpoint joins an existing API function (the Api stack is at 484 of 500 resources).
- Out of scope: landing route change, new scoring, push notifications, "Send a flex", Hall of Fame changes, minutes or calorie-based raids (open question in the source, left for a later feature).
