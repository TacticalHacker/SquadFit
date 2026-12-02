# Feature Specification: Catch unticked sets

**Feature Branch**: `025-unticked-set-drafts`

**Created**: 2026-12-02

**Status**: Draft

**Input**: User description: "Catch unticked sets (SquadFit logging spec, Dec 2 2026, section 2; rollout step 1). Gym sets get filled in but never ticked (e.g. Leg Extension 26 Nov, Hanging Leg Raises 28 Nov), so figures are wrong. Filled-in sets that were never ticked get one clear prompt, and untouched prefills are never saved. Only ticked sets count. Leave prompt (Mark done / Keep as draft / Discard), amber 'N not ticked' label on the Workouts list, a once-only morning review for earlier days, and a one-off migration."

## Context: what exists today

- A gym set is either ticked (done) or not. Sets saved without a tick are already stored as "not ticked".
- Ticked-only already applies to: volume (since feature 023), PRs, workout days, streaks, the raid, squad boards, Hall of Fame, the feed and share cards.
- Unticked sets still count toward an exercise's **minutes and calories**, so they feed the day's total and the calories burned in the food ledger.
- Leaving the exercise sheet without saving keeps the values as a draft **on this device only**. Nothing prompts the member, and the Workouts list cannot tell a ticked exercise from one with only unticked sets.
- "Repeat last session" fills exercises with unticked on-device drafts.

This feature makes an unticked set an explicit **draft set**, has it count toward nothing, and puts it in front of the member until they resolve it.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Drafts never count (Priority: P1)

A member who fills in sets but forgets to tick them doesn't inflate their own figures or the squad's. A draft set adds nothing to minutes, calories burned, volume, PRs, workout days, streaks, the raid, boards or Hall of Fame. Existing history is corrected once.

**Why this priority**: This is the data fix. The rest of the feature is about prompting; this part makes the numbers right, and the rollout puts it first.

**Independent Test**: Save an exercise with 3 filled sets and none ticked. The day's minutes and calories, the food ledger's "burned", volume, streak and raid don't change. Tick one set and save: only that set counts.

**Acceptance Scenarios**:

1. **Given** an exercise saved with 3 sets, none ticked, **When** the member views the day, **Then** the day's minutes, calories and volume include none of those sets, and the day is not a workout day unless something else counts.
2. **Given** the same exercise with 1 of 3 sets ticked, **When** saved, **Then** only the ticked set counts toward minutes (2.5), calories (15), volume and PR checks.
3. **Given** history from before this feature (e.g. 26 Nov Leg Extension, 3 unticked sets of 75 kg × 15), **When** the operator runs the migration, **Then** that entry adds 0 kg volume and 0 minutes, and every member's stored figures, squad stats, raid totals and Hall of Fame are rebuilt from ticked sets only.
4. **Given** the migration has already run, **When** it runs again, **Then** nothing changes.

---

### User Story 2 - Prompt when leaving with unticked sets (Priority: P1)

A member closes an exercise that has filled-in but unticked sets. A bottom sheet says "2 sets not ticked" with **Mark done**, **Keep as draft** and **Discard**.

**Why this priority**: This catches the problem when it happens, while the member still remembers whether they did the sets.

**Independent Test**: Open an exercise, enter weight and reps in two sets without ticking, close the sheet. The prompt appears. Each of the three buttons behaves as described below.

**Acceptance Scenarios**:

1. **Given** an exercise screen with 2 edited, unticked sets, **When** the member closes it (close button, swipe down, backdrop, Save), **Then** a bottom sheet says "2 sets not ticked" with Mark done, Keep as draft and Discard.
2. **Given** the prompt, **When** the member taps **Mark done**, **Then** those sets are ticked and saved, and count like any ticked set (PR badge, raid toast, streak).
3. **Given** the prompt, **When** the member taps **Keep as draft**, **Then** the sets are saved as drafts and count toward nothing.
4. **Given** the prompt, **When** the member taps **Discard**, **Then** the unticked sets are removed. Ticked sets on the same exercise are kept, and an entry left with no sets is deleted.
5. **Given** an exercise whose sets are all ticked, or whose only unticked sets are untouched prefills, **When** the member closes it, **Then** no prompt appears.
6. **Given** the prompt is open, **When** the member dismisses it without choosing, **Then** they return to the exercise screen with nothing lost.

---

### User Story 3 - Untouched prefills are never saved (Priority: P1)

Sets that the app filled in (Repeat last session now, and last-session prefill in the next feature) live only on screen until the member ticks or edits them. If the member leaves without touching them, they disappear.

**Why this priority**: Without this, the next feature (prefill) would create drafts for every exercise opened.

**Independent Test**: Use Repeat last session, open one of the exercises, close it without touching anything. Nothing is saved, no prompt is shown, and the exercise shows no draft label.

**Acceptance Scenarios**:

1. **Given** an exercise with prefilled sets only, **When** the member closes it untouched, **Then** nothing is saved and the prefill is gone the next time it opens (until a prefill feature fills it again).
2. **Given** a prefilled set, **When** the member edits its weight or reps, **Then** it becomes an edited, unticked set (covered by the prompt in Story 2).
3. **Given** a prefilled set, **When** the member ticks it, **Then** it keeps its values and counts as done.

---

### User Story 4 - See unticked sets on the Workouts list (Priority: P2)

On the Gym tab, any exercise with draft sets shows an amber "2 not ticked" label in place of its usual done summary. Tapping it opens the exercise.

**Why this priority**: It catches drafts the member kept on purpose, or ones saved from another device or by their AI agent.

**Independent Test**: Keep 2 sets as drafts on one exercise. Its row shows "2 not ticked" in amber. Tap it: the exercise opens.

**Acceptance Scenarios**:

1. **Given** an exercise with 2 draft sets and 0 ticked sets, **When** the Gym tab loads, **Then** its row shows "2 not ticked" in the warning colour instead of the done summary.
2. **Given** an exercise with 3 ticked sets and 1 draft set, **When** the Gym tab loads, **Then** the row shows "1 not ticked" (the warning wins over the done summary).
3. **Given** a day the member can no longer edit, **When** they view it, **Then** draft sets are not labelled or shown; they are simply not counted.

---

### User Story 5 - Morning review of earlier days (Priority: P3)

The day after leaving drafts, the Workouts screen shows them once: "Yesterday: 3 sets not ticked · Review". Review opens that day while it is still editable.

**Why this priority**: It catches drafts that were never revisited. It is useful but not required for correct data.

**Independent Test**: Keep drafts on yesterday's date. Open Workouts today: the line appears once. Tap Review: it opens yesterday's Gym tab. Reload: the line does not appear again.

**Acceptance Scenarios**:

1. **Given** draft sets on one or more earlier days still inside the edit window, **When** the member opens Workouts on today, **Then** one line shows the most recent such day ("Yesterday" or the weekday name) and its count: "Yesterday: 3 sets not ticked · Review".
2. **Given** the line was shown, **When** the member taps Review or dismisses it, **Then** it does not show again for that day.
3. **Given** draft sets only on days older than the edit window, **When** the member opens Workouts, **Then** no line is shown.
4. **Given** midnight passes in the member's timezone, **When** a day with drafts becomes "earlier", **Then** its drafts stay drafts and still count toward nothing (no automatic ticking).

---

### Edge Cases

- **Mixed sets**: ticked and draft sets coexist on one exercise. Only ticked ones count; the prompt and label count only the drafts.
- **Bodyweight sets (0 kg)**: a draft at 0 kg still counts as a draft (prompted, labelled). Ticked 0 kg sets still add 0 volume.
- **Cardio**: has no sets or tick and is unaffected.
- **Another device / AI agent**: drafts saved elsewhere appear in the list label and morning line. On-device unsaved edits from the old draft mechanism stay on that device only.
- **Locked day**: the prompt never appears on a day outside the edit window (it is read-only), and Mark done is not offered there.
- **Save fails** (offline, stale): the prompt's choice is kept on the device as before, and the error is shown; nothing is lost.
- **Discard on a saved entry** that had only drafts: the entry is removed, like deleting the exercise for that day.
- **Concurrent edit**: a draft saved from another device after this screen loaded follows the existing "a saved version also exists" handling.

## Requirements *(mandatory)*

### Functional Requirements

**Counting**

- **FR-001**: A set saved without a tick MUST be a draft set. Draft sets MUST count toward nothing: minutes, calories (including the food ledger's calories burned), volume, PRs, workout days, streaks, raid contributions, squad boards, Hall of Fame, feed events, share figures, the muscle map and "training now".
- **FR-002**: Ticked sets MUST keep today's rules: 2.5 minutes and 15 kcal per ticked set, volume from ticked sets.
- **FR-003**: Every place that computes these figures MUST use the same ticked-only rule. Totals the server receives from a client are recomputed, as today.

**Prefills**

- **FR-004**: Sets the app fills in (Repeat last session, and future last-session prefill) MUST be marked as prefilled on screen and MUST NOT be saved unless the member ticks or edits them.
- **FR-005**: Editing a prefilled set's weight or reps MUST make it an edited set. Ticking it MUST keep its values and mark it done.

**Leave prompt**

- **FR-006**: Leaving an editable exercise screen (any close path, including Save) with one or more edited, unticked sets MUST open a bottom sheet titled "N set(s) not ticked" with **Mark done**, **Keep as draft** and **Discard**.
- **FR-007**: Mark done MUST tick those sets and save. Keep as draft MUST save them as drafts. Discard MUST remove only the unticked sets and keep ticked sets; if no sets remain, the day's entry for that exercise MUST be removed.
- **FR-008**: Dismissing the prompt without a choice MUST return to the exercise screen with nothing lost.
- **FR-009**: The prompt MUST NOT appear when the only unticked sets are untouched prefills, when there are none, or on a day that cannot be edited.

**Workouts list**

- **FR-010**: On an editable day, an exercise row with draft sets MUST show "N not ticked" in the warning colour in place of its done summary; tapping it MUST open the exercise.
- **FR-011**: On a day that cannot be edited, draft sets MUST NOT be shown or labelled.

**Morning review**

- **FR-012**: On today's Workouts screen, if any earlier day inside the edit window has draft sets, the screen MUST show one line for the most recent such day: "<Yesterday | weekday>: N sets not ticked · Review". Review MUST open that day.
- **FR-013**: The line MUST show at most once per day with drafts, per device. Review or dismiss hides it for that day.
- **FR-014**: When a day passes in the member's timezone, its drafts MUST stay drafts. They are never ticked automatically, and once the day leaves the edit window they can no longer be changed.

**Migration**

- **FR-015**: A one-off, re-runnable operator command MUST recompute every stored gym entry's figures under FR-001/FR-002, then squad stats, live raid contributions and Hall of Fame data MUST be rebuilt for every member (the existing squad backfill). Ended raids already counted ticked sets only, so their totals do not change.
- **FR-016**: The migration MUST NOT tick, delete or change any set; it changes only derived figures. Running it twice MUST give the same result.

**Agents**

- **FR-017**: Sets written by the member's AI agent follow the same rule: unticked sets are drafts.

### Key Entities

- **Set**: weight, reps and a tick. Ticked = done and counted. Saved unticked = **draft**, counted nowhere. Prefilled = on screen only, never stored until ticked or edited.
- **Gym entry**: one exercise on one day, holding its sets and derived figures (minutes, calories, volume). Figures come from ticked sets only.
- **Review marker**: per device and day, records that the morning line for that day was shown.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After the migration, the 26 Nov Leg Extension entry adds 0 kg to volume (down from 3,375 kg) and 0 minutes and calories to that day.
- **SC-002**: 100% of draft sets are excluded from minutes, calories, volume, PRs, workout days, streaks, raid, boards and Hall of Fame, checked on one exercise with mixed ticked and draft sets.
- **SC-003**: Every close path out of an exercise with edited, unticked sets shows the prompt, and closing an exercise with only untouched prefills saves nothing (0 entries created).
- **SC-004**: A member resolves the prompt with one tap.
- **SC-005**: Every exercise with drafts on an editable day carries the "not ticked" label; none on a locked day do.
- **SC-006**: The morning line appears at most once per day with drafts on a device.

## Assumptions

- **Minutes and calories become ticked-only.** Feature 006 counted every set (its clarification 1). The input says drafts "never count", so this spec reverses that rule. As a result, calories burned in the food ledger and on the day may drop for members who don't tick sets.
- A draft is a saved set with no tick. No new stored state is needed beyond what exists, apart from recomputed figures.
- The existing on-device draft (unsaved edits kept when the sheet closes) stays as a safety net for a closed tab or crash. When the prompt appears, its choice replaces that path.
- "Edited" means the member changed the set's weight or reps, or added the set themselves. A set added with **+ Add set** counts as edited.
- The morning line is remembered per device, like other one-time prompts (e.g. the raid stamp). It covers the most recent earlier editable day only.
- Raid contributions, PRs, workout days and boards already ignore unticked sets. For them, the migration is a rebuild that should change nothing. The figures that actually change are minutes, calories and any stored volume not yet backfilled by feature 023.
- Wording follows existing copy rules (wording lives in the shared copy file). The amber label uses the warning (copper) colour, not the accent.
- No squad, public or MCP response gains a new field. Drafts are visible only to their owner.
