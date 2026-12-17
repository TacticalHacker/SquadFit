# Feature Specification: Gym floor look

**Feature Branch**: `033-gym-floor-look`

**Created**: 2026-12-17

**Status**: Draft

**Input**: Roshan: "revamp it to make the UI a little more appealing ... right now it looks a bit dull ... this app
is mainly used in the gym between workouts so user experience is a big deal", and "make this site mobile first ...
maybe 99% of the time it's mobile, iPhone screen and Samsung Galaxy S25 screen".

## Clarifications

### Session 2026-12-17

- Q: Which direction? Three phone prototypes were shown (A: Training Log turned up, B: Scoreboard, C: Squad
  Arcade). → A: **A, with B's big Tick button**: keep the warm paper and turmeric look, make the set logger and the
  league bigger and bolder, and tick the set in focus with one large button in thumb reach.
- Q: Which screens? → A: The set logger (strength drawer) and the league card on Squad, the two screens used most
  between sets. Other screens keep their look and pick up the bolder type over time.
- Q: Target sizes? → A: 360 × 780 CSS px (Galaxy S25) and 402 × 874 (iPhone 17); nothing may overflow at 360.

## User Scenarios & Testing

### User Story 1 - Log the next set at a glance (Priority: P1)

Between sets the member opens an exercise and sees the next set large, in the middle of the sheet, with big
weight and reps steppers. One big green **Tick set N** button sits at the bottom where the thumb rests. Ticking
it saves the set (feature 031 unchanged), turns that set's line green and moves the focus to the next set.

**Acceptance Scenarios**:

1. **Given** an exercise with four sets prefilled from last time, **When** the drawer opens, **Then** set 1 is in
   focus with large steppers and the footer shows **Tick set 1** above **Done**.
2. **Given** set 2 is in focus, **When** the member taps **Tick set 2**, **Then** set 2 is ticked and saved, its line
   turns green, and set 3 comes into focus.
3. **Given** every set is ticked, **Then** nothing is in focus, the Tick button is gone and **Done** is the turmeric
   primary button.
4. **Given** a ticked set, **When** the member taps its line, **Then** it comes into focus so its weight or reps can
   be changed (a change on a ticked set still saves on its own, feature 031).
5. **Given** any set's box, **When** tapped, **Then** that set ticks or unticks, as before.
6. **Given** a locked day, **Then** sets show as lines only, with nothing in focus and nothing tappable.
7. On a 360 px wide screen, weights up to 5 characters ("102.5") and "reps per arm" fit without overflow.

### User Story 2 - See where you stand this week (Priority: P2)

On Squad, the league card opens with "Your week": the member's rank and points in large type, a bar showing how
close they are to the member above, the gap line, and the existing rival line right under it. The ranking below
uses larger names and points, and the leader gets a crown.

**Acceptance Scenarios**:

1. **Given** the member is ranked, **Then** "Your week" shows "#rank" and points, and when someone is above, a bar
   filled to points ÷ (points + gap) and "N behind Name".
2. **Given** the member is #1, **Then** the bar is hidden and the line reads "N ahead of Name".
3. **Given** the member is hidden or not yet ranked, **Then** "Your week" is not shown and the card is as before.

## Requirements

- **FR-001**: Logging a set still takes one tap (Product Principle 1). Changing a ticked set takes one extra tap to
  bring it into focus; this is accepted because it is rare and protects done sets.
- **FR-002**: No change to saving, drafts, the "N sets not ticked" sheet, PRs, totals or any API.
- **FR-003**: Colours only through tokens. New token `--on-success` for text on the green fill. Green marks done
  sets only; turmeric stays the one accent.
- **FR-004**: Tap targets at least 44 px; the Tick button 64 px tall, full width.
- **FR-005**: Accessible names: each box "Set N done" (pressed state), each line "Set N: W kg × R. Tap to change".

## Success Criteria

- **SC-001**: At 360 px and 402 px wide, in light and dark mode, the drawer and the league card show no overflow.
- **SC-002**: The member can log a full exercise with only the footer button (no aiming at small boxes).
