# Feature Specification: Fast gym logging

**Feature Branch**: `036-fast-gym-logging`

**Created**: 2026-12-17

**Status**: Draft

**Input**: Roshan's redesign plan for the dashboard and set logger (the app is used almost only on a phone, between
sets). From the mockups he picked **"Phone-only changes"**: everything that needs no new server data, in one PR, in
his priority order. Squad nudges, a squad mate's last set in the logger and "just finished Legs" need new data and
are left for later.

## What changes

### 1. Top of Workouts

- The December touches from feature 032 go: the tree / sparkle mark after the wordmark, the header lights, the snow
  and its toggle, and the greeting line under the date. The header is the wordmark, notifications, settings and the
  profile picture.
- Search folds into a round button at the start of the muscle tabs. Tapping it opens the search box (focused) above
  the tabs; its ✕ clears the search and folds it away. Picking a tab, a muscle or an exercise folds it too.
- Kept as they are: the date row with the streak, the week strip, the squad strip, Gym | Activities and the bottom
  tab bar (phones already had it).

### 2. Set logger (strength)

- **Chips under the weight**: −2.5, +2.5, +5, +10 (in the set's own unit, e.g. kg each for dumbbells). They behave like
  typing a weight (later untouched sets follow).
- **Tap the weight to type it** (already there) now sits over the chips, with a decimal keypad.
- **Last time**: the set in focus shows last session's matching set, "Last: 80 kg × 10".
- **One button to log**: the focused card's own box is gone (it duplicated the footer button); it comes back only on a
  done set, to untick it. The footer button reads **Log set N**.
- **Header ••• and ✕**: ✕ closes the same way Done did (sets are already saved). ••• opens a small sheet with the rest
  timer length, **Remove set N** (unticked last set only) and **Remove from this day** (tap twice).
- **Rest timer**: logging a set while another is still to do starts a pill above the Log button: "Rest 1:28", **+30s**,
  **Skip**. It counts from a fixed end time (right after the phone was locked) and at zero vibrates once where the
  phone allows, then folds away. Logging the next set early restarts it; unticking stops it. Length: Off, 1:00, 1:30
  (default), 2:00, 3:00, kept on this phone only.

## Not in this feature (needs new data)

- Nudge a squad mate, quick replies, "Nikhil just finished Legs", a squad mate's last set on this exercise in the
  logger, the finish summary card with an auto post.
- Splitting an exercise per equipment (feature 029 already keeps stats per equipment through the chips).

## Acceptance

1. **Given** the Workouts page on 17 December, **Then** there is no tree mark, lights, snow or greeting.
2. **Given** the muscle tabs, **When** the round search button is tapped, **Then** the search box opens focused;
   **When** its ✕ is tapped, **Then** the search is cleared and folds away.
3. **Given** a set in focus at 40 kg, **When** +5 is tapped, **Then** it shows 45 kg and later untouched sets follow.
   −2.5 is disabled below 2.5.
4. **Given** last session had set 2 at 80 kg × 10, **When** set 2 is in focus, **Then** "Last: 80 kg × 10" shows.
5. **Given** an unticked set in focus, **Then** its card has no box and the footer reads **Log set N**.
6. **Given** a four-set exercise, **When** set 1 is logged, **Then** a rest pill counts down from the chosen length;
   **+30s** adds 30 seconds and **Skip** hides it. Logging the last open set starts no timer.
7. **Given** the ••• sheet, **Then** it holds the rest choice, **Remove set N** (only for an unticked last set) and
   **Remove from this day** (only when the exercise is saved on this day).
8. Every tap target stays at least 44 px; colours only from the theme tokens.
