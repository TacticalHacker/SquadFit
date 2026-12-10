# Feature Specification: Tick saves the set

**Feature Branch**: `031-tick-saves-set`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Tick saves the set (gym logger, refines features 006 and 025). Today a ticked set lives only on the phone until the member taps Save in the gym drawer, so while someone is mid-workout the squad's "training now", the raid, the league and PR feedback don't see anything; members who tick and lock the phone between lifts leave work unsent. Change: ticking or unticking a set saves the exercise for that day right away (debounced, one request in flight, latest state wins), and editing a ticked set saves it too. Untouched prefilled rows are never saved; edited-but-unticked rows are kept as draft sets as with 025's "Keep as draft". Save becomes "Done" (still asks "N sets not ticked"). Cardio keeps an explicit Save. No stream of toasts: a quiet saved/saving state in the drawer and one summed toast on close. No signal: keep sets on the phone, show "not sent", retry when back online while the drawer is open; the list marks the exercise "Not sent". Locked days never save. Jump hold and past-logs question keep working. Saves are debounced and the page refreshes once on close. Success: 3 sets logged set by set = one tap per set plus one to close; another member sees "training now" within a minute of the first tick."

## Context

The gym drawer is where members log sets between lifts, phone in one hand, often on weak signal (PRODUCT.md: fast set logging is the job the app must do best). Since feature 025 a set counts only when it is ticked, but the tick itself changes nothing outside the phone: the work reaches the server only when the member taps **Save**. The UX critique of 2026-12-10 (finding F6) measured 11 taps to log three sets one at a time, and found that the squad features the product is built around ("training now", the raid bar, the weekly league, PR feedback) stay blind while someone is actually training.

This feature makes the tick the save. It changes when sets are sent, not what counts: every rule of features 006, 019, 025 and 029 about which sets count stays as it is.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A tick is saved without a Save tap (Priority: P1)

A member opens Bench Press, does a set, ticks it and puts the phone away. The set is saved for that day without any further tap. They come back after the next set, tick it, and it is saved too. When the exercise is finished they tap **Done** (or swipe the sheet away) and nothing is left to send.

**Why this priority**: This is the whole change. It removes the Save step from every set and is what lets the squad see training while it happens.

**Independent Test**: Open an exercise on today, tick one set, close the app without tapping anything else, reopen: the set is saved and counted (day totals, "Today" tab, the member's own squad profile).

**Acceptance Scenarios**:

1. **Given** an exercise with prefilled sets on an editable day, **When** the member ticks set 1, **Then** within a few seconds that set is stored for the day as a completed set and the drawer shows it as saved, with no Save tap.
2. **Given** set 1 is ticked and saved, **When** the member ticks set 2 and set 3 in quick succession, **Then** the server ends up with exactly the three ticked sets and their values as shown on screen, in order, whatever order the requests finished in.
3. **Given** a ticked, saved set, **When** the member changes its weight or reps, **Then** the change is saved the same way without a Save tap.
4. **Given** a ticked, saved set, **When** the member unticks it, **Then** it is saved as a draft set (kept, but it counts toward nothing), exactly as feature 025's "Keep as draft".
5. **Given** prefilled rows the member never touched, **When** any save happens, **Then** those rows are not sent and still appear on screen as prefills.
6. **Given** the member has ticked sets, **When** they tap **Done**, **Then** the drawer closes; if every ticked change is already saved, no further request is needed.
7. **Given** edited rows that are not ticked, **When** the member taps **Done** or closes the sheet any other way, **Then** the "N sets not ticked" question appears as today (Mark done / Keep as draft / Discard).
8. **Given** a cardio exercise, **When** the member changes minutes, incline or speed, **Then** nothing is sent until they tap **Save**, as today.

---

### User Story 2 - The squad sees training while it happens (Priority: P1)

A member ticks their first set of the day. Within a minute, the other members' Workouts screen shows them as training now (if they share that) and trained today, the raid bar includes the new kilograms, and the member's league points for the workout day are in.

**Why this priority**: It is the reason the change matters for the product's main claim (the squad). It comes with Story 1 at no extra cost, but it has its own measurable outcome.

**Independent Test**: With two accounts, A ticks a set and does nothing else; B's Workouts screen, refreshed or after its normal poll, shows A as trained today, and as training now when A has that setting on.

**Acceptance Scenarios**:

1. **Given** member A has "Show squad when I'm training" on, **When** A ticks their first set of the day, **Then** member B sees A as training now within 60 seconds, without A tapping anything else.
2. **Given** a live raid, **When** A ticks a set that counts toward it, **Then** the raid total others see includes it within 60 seconds.

---

### User Story 3 - One calm summary instead of a stream of toasts (Priority: P2)

While the drawer is open, each save is acknowledged quietly inside the drawer (saving, then saved). When the member closes the drawer after saves happened, one toast sums up what the session earned: PRs, league points, kilograms added to the raid, and the program day that now counts.

**Why this priority**: Without it, per-set saves would bury the drawer in notifications and hide the PR moment. It is polish on top of Stories 1 and 2.

**Independent Test**: Tick three sets that make one PR and add league points, then close: exactly one toast appears, showing one PR and the total points of the three saves.

**Acceptance Scenarios**:

1. **Given** the drawer is open, **When** a save starts and finishes, **Then** the drawer shows a quiet status line ("Saving…", then "Saved") and no toast appears.
2. **Given** several saves happened while the drawer was open, **When** the drawer closes, **Then** one toast shows: the PR count for the exercise that day as of the last save, the sum of league points added by those saves (with the final rank), the sum of kilograms added to the raid, and "Day N counts" when any save made the program day count.
3. **Given** no save happened while the drawer was open, **When** it closes, **Then** no toast appears.
4. **Given** the drawer closes after saves, **Then** the rest of the screen (day totals, week strip, streak, squad strip) is brought up to date once, not after every set.

---

### User Story 4 - No signal never loses or blocks a set (Priority: P2)

In a basement gym with no signal, the member ticks sets. The app keeps them on the phone, says plainly that they are not sent yet, and sends them as soon as the connection is back while the drawer is open. If the member closes the drawer first, the exercise is marked "Not sent" in the list and opening it shows the sets and sends them.

**Why this priority**: Gyms are where signal is worst. Saving on every tick makes failures more frequent than before, so the failure path has to be calm and honest.

**Independent Test**: With the network off, tick two sets: the drawer says they are not sent and nothing crashes. Turn the network on with the drawer open: they are sent without a tap. Repeat but close the drawer first: the list shows "Not sent"; opening the exercise sends them.

**Acceptance Scenarios**:

1. **Given** no connection, **When** the member ticks a set, **Then** the set stays on screen as ticked, is kept on the phone, and the drawer shows "Not sent yet, kept on this phone" instead of an error page.
2. **Given** unsent sets and the drawer still open, **When** the connection returns, **Then** they are sent without a tap and the status changes to "Saved".
3. **Given** unsent sets, **When** the member closes the drawer, **Then** the exercise row in the list is marked "Not sent", and the sets are not lost on reload.
4. **Given** an exercise marked "Not sent", **When** the member opens it with a connection, **Then** the kept sets are sent.
5. **Given** the server rejects a save for a reason other than the connection (for example the day just became locked), **Then** the drawer shows that reason and stops saving, as it does today.

---

### Edge Cases

- **Rapid ticks**: several ticks within a second produce at most one request in flight; the last state on screen is what ends up stored.
- **Tick then close at once**: a change still waiting to be sent when the drawer closes is sent anyway (or kept as "Not sent" if that fails); closing never drops it.
- **Day becomes locked while open** (midnight passes, edit window moves): the next save is refused, the drawer says the day can no longer be edited, and nothing more is sent.
- **Big jump hold** (feature 019): a ticked set flagged as a big jump is saved like any other; the "Big jump — typo?" / **Looks right** flow still works on the saved entry, and nothing about the hold's counting changes.
- **Past-logs question** (feature 029): asked before the first set as today; answering it still reloads the exercise.
- **Equipment chip change**: changes only unticked rows, so it causes no save by itself.
- **Another device saved in between**: the latest save wins, as with today's full saves; the on-device draft rules for "a saved version also exists" still apply.
- **Unticking the last ticked set** of an exercise with no other rows edited: saved as a draft set (feature 025); removing the exercise from the day is still the explicit "Remove from this day".
- **Repeat last session** (prefilled drafts): nothing is sent until a set is ticked, as today.
- **Past editable day** (yesterday, the day before): same behaviour as today's date; locked days never save.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: On an editable day, ticking or unticking a strength set MUST save that exercise's sets for the day without any other tap.
- **FR-002**: Changing the weight or reps of a ticked set MUST save the same way.
- **FR-003**: Changes to unticked rows, to the equipment chip, or to cardio fields MUST NOT trigger a save by themselves.
- **FR-004**: A save MUST send the ticked rows and the member's own edited unticked rows (as draft sets, feature 025), and MUST NOT send untouched prefilled rows.
- **FR-005**: Saves MUST be grouped: ticks and edits within a short pause (about one second) produce one save, at most one save is in flight per exercise, and the state stored at the end MUST equal the state on screen at the last change.
- **FR-006**: The strength drawer's main button MUST read "Done" and close the drawer; it MUST still ask "N sets not ticked" when edited unticked rows remain, and send any change still waiting before closing.
- **FR-007**: Cardio exercises MUST keep the explicit Save button and today's behaviour.
- **FR-008**: While the drawer is open, the result of a save MUST be shown inside the drawer as a quiet status (saving, saved, not sent) and MUST NOT show a toast.
- **FR-009**: When the drawer closes after one or more saves, the app MUST show one toast summarising them: PRs for that exercise that day as of the last save, the sum of league points added (with the latest rank when it changed), the sum of raid kilograms added, and the program day when any save made it count.
- **FR-010**: The rest of the Workouts screen MUST be refreshed from the server once when the drawer closes after saves, not after each save; the exercise's own row and the day's totals MUST reflect each save as it returns.
- **FR-011**: A save that cannot reach the server MUST keep the drawer's state on the phone at once, show "Not sent yet, kept on this phone", and be retried automatically when the connection returns while the drawer is open.
- **FR-012**: An exercise with kept, unsent sets MUST be marked "Not sent" in the list (replacing today's "Draft" label for that case), and opening it with a connection MUST send them.
- **FR-013**: A save refused by the server for any other reason MUST show the server's message in the drawer and stop further automatic saves for that drawer; "day can no longer be edited" MUST also switch the drawer to read-only.
- **FR-014**: Locked days MUST never save.
- **FR-015**: Which sets count (ticked, reps ≥ 1), totals, PRs, the jump hold, equipment rules, raid, league, program and feed rules MUST be unchanged; the server MUST stay the only place totals and points are computed.
- **FR-016**: The server MUST keep stamping each set's done time when it is first ticked (feature 023), so a set ticked and saved now carries its real time.
- **FR-017**: All new wording MUST live in the app's wording file with the other gym copy, and never say "failed" or "error" for a set kept on the phone.

### Key Entities

- **Gym entry** (existing): one exercise on one day with its sets; unchanged in shape. It is now written more often (once per grouped change instead of once per drawer).
- **On-device draft** (existing, feature 006 FR-023): the drawer state kept on the phone. It now also stands for "not sent yet" when a save could not reach the server.
- **Session summary** (new, on the phone only): what the saves made while one drawer was open added up to (PRs as of the last save, league points, raid kilograms, program day), shown once on close. Never stored.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Logging three sets of one exercise one at a time, with last session's values, takes 4 taps (one tick per set plus Done), down from 11.
- **SC-002**: Another member sees a member as trained today (and training now, when shared) within 60 seconds of that member's first tick of the day, with no other action from them.
- **SC-003**: With the connection off, ticking sets never shows an error page and never loses a ticked set: 100% of sets ticked offline are on the server within 60 seconds of the connection returning while the drawer is open, or on the next open of that exercise.
- **SC-004**: Closing the drawer after any number of saves shows exactly one toast, and none when nothing was saved.
- **SC-005**: For a typical session (about 20 ticked sets over an hour), the number of saves is no more than one per tick, and the full screen refreshes at most once per exercise.

## Assumptions

- The existing gym entry save (full put of the day's sets for one exercise) is reused as is; no new route or data is needed, and its server-side refreshes (squad stats, league, raid, program) per save are acceptable for a squad of about three members.
- A grouping pause of about one second is short enough to feel immediate and long enough to merge quick double ticks.
- "Training now" keeps its current 45-minute window and opt-in setting (feature 023); only the moment the server learns about the set changes.
- Automatic retry happens only while the drawer is open; a background send after it closes is out of scope (the "Not sent" mark plus sending on next open covers it).
- The refinements already made on this branch from the same critique (offline-safe action calls, error pages, last session's remaining sets coming back on reopen, weight/reps fill-down, ink tick boxes, list-first Workouts layout) are the base this feature builds on.
