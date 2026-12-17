# Feature Specification: Clear set flow

**Feature Branch**: `037-clear-set-flow`

**Created**: 2026-12-17

**Status**: Draft

**Input**: Roshan, after trying feature 036 (PR 29): "There is no option to mark the first one done without going to
second, then when i go to third,. then what". His screenshot showed set 1 in focus with no box and the green
**Log set 1** button, while sets 2 and 3 still had empty boxes. It wasn't clear that the button ticks set 1, and
nothing said what happens after the last set. Then, on the first version of this PR: "so when logging the first set only
there should be. an option to Tick mark it".

## What changes

- **The button says where you are**: **Log set 1 of 3**. Tapping it ticks that set, and the next set comes into focus.
- **Only the set being logged has a tick box** (turmeric outline, top right of its card); one tap logs it, the same as the footer button. Sets still to do have no box. A set
  that isn't in focus can still be tapped to change it (it then gets the Log button).
- **Logged sets read as done**: a green line with **Logged** and the green box (tap the box to untick).
- **A logged set opened to fix it** gets **Back to set N** instead of closing the sheet (its edits save on their own).
- **After the last set**: "All 3 sets logged" and a turmeric **Finish exercise** button, which closes the sheet the way
  Done did. The header ✕ still closes too.
- **Rest pill** names the next set: "Rest 1:28 then set 2".
- Screen readers hear "Set N logged" after each log.

## Acceptance

1. **Given** three sets with set 1 in focus, **Then** set 1's card has a tick box, the footer reads **Log set 1 of 3**, and
   sets 2 and 3 have no box. Tapping either the box or the button logs set 1.
2. **When** it's tapped, **Then** set 1 shows **Logged** with a green box, set 2 is in focus and the button reads
   **Log set 2 of 3**.
3. **Given** set 1 logged and tapped open while set 2 is still to do, **Then** the footer reads **Back to set 2**, and
   tapping it puts set 2 back in focus.
4. **When** the last set is logged, **Then** the footer shows "All 3 sets logged" and **Finish exercise**, which closes.
