# Research: Squad on the Workouts Screen

## R1. Where "trained today" comes from

- **Decision**: The stats rebuild (`buildMemberStats`) stores `lastWorkoutDate`, the latest date with a workout entry
  under `isWorkoutEntry`. The pulse checks `lastWorkoutDate === localDate(now, member.timezone)`.
- **Rationale**: `refreshSquadStats` already runs after every gym save/delete, activity create/delete, merge and jump
  confirm, from app and MCP, and already reads all entries. The pulse then needs one `BatchGet` of `SQUADSTATS`
  instead of one entry query per member (as `/squad/today` does).
- **Alternatives**: query each member's entries for today (N queries every 60 s per viewer; rejected). Add a new
  per-day item (more writes, more code; rejected).

## R2. "Training now" without start/stop

- **Decision**: The server sets each strength set's `doneAt` when it is newly ticked, in `saveGymEntry` through
  pure `stampDoneAt(prevSets, nextSets, nowIso)`:
  - matched by index: ticked before and now → keep the old `doneAt`
  - newly ticked → `nowIso`
  - unticked → none
  Cardio gym entries and activity entries use their `createdAt`.

  The rebuild then derives `lastDone = { at, date }`, the maximum over entries of those times. An entry counts only
  when the time falls on the entry's own date in the member's timezone (`localDate(at, tz) === entry.date`). A
  backfill for an earlier day therefore never counts.

  Training now = setting on ∧ `lastDone.date === member today` ∧ `now − lastDone.at < 45 min`.
- **Rationale**: Edits keep their `doneAt` and unticks remove it, so neither restarts the window (FR-012). MCP saves go
  through `saveGymEntry` and count the same way (FR-016). Old sets have no `doneAt`, so they never count.
- **Edge**: deleting a set in the middle shifts the indexes. A later ticked set that lands on a previously
  unticked index looks newly ticked. That's acceptable: it only extends the 45-minute signal.
- **Alternatives**: a profile attribute `lastDoneAt` written on save. Rejected: it can't fall back when the latest
  set is unticked or deleted, and it adds a write.

## R3. Save times never leave the server

- **Decision**: The pulse returns members already in strip order and never returns `lastDone.at`.
- **Rationale**: Constitution VI 2.9.0 allows the time "used only to order the strip". The source spec's
  `lastDoneAt` field is dropped.

## R4. No 30-second cache

- **Decision**: No server cache. Every pulse request reads fresh data.
- **Rationale**: The squad has tens of members, and each request is 4 reads plus avatar signing. A per-container
  cache would also need a bypass for the saver (FR-008) and doesn't work across Lambda containers. Constitution VII:
  build only what's needed. Revisit if the read cost shows up.

## R5. Raid "today"

- **Decision**: `raidContribution` also returns `dayKg: Record<date, rawKg>`, keyed by the entry's own date within
  the raid days. It's stored on the contribution item and written on change as today. "Today" for the raid is the
  squad-timezone date (feature 021).
  - Counted today per member = `countedKg(raw) − countedKg(raw − dayKg[today])`. The cap is applied from the end,
    so only kg under the cap counts.
  - Squad today = Σ counted today. Before today = total − today.
  - Days left including today = `diffDays(raidDays.to, today) + 1`.
  - `raidDayTarget = max(0, target − beforeToday) / daysLeft`. `done` = today ≥ target, or the whole target is
    already reached.
- **Note**: Contributions written before deploy have no `dayKg`, so their today is 0 until the member's next save.
  Raids only count while live, so the next save fixes it. `pnpm admin squad backfill` also rebuilds every member.

## R6. Contributor list and count

- **Decision**: Each `split.segments[]` gains `todayKg`, in the same first-contributed order. The card gains
  `stillToContribute`, the number of visible members (`leaderboardVisible`) with no counted kg. The number is `null`
  when "Show contributors" is off. It counts only members allowed to contribute: when `lateJoiners` is false,
  members created after the start are excluded. The viewer is counted if they haven't contributed yet.
- The "You: x kg" line is replaced by the list, and the viewer's own % stays on their row as `(you) · y%`. It stays
  when contributors are off, as today.

## R7. Volume fix

- **Decision**: `gymTotals` volume sums only `completed` sets. Minutes and calories still count every set
  (feature 006). The drawer preview uses the same function, so it changes too. The backfill command
  `pnpm admin gym volume-backfill` scans gym strength entries and rewrites `volumeKg` where it differs (an update
  conditional on `updatedAt`). It can be re-run safely. Raid totals are untouched (R in spec).

## R8. One-time prompt

- **Decision**: The pulse returns `you.askTrainingNow = trainedToday ∧ !showTrainingNow ∧ !trainingPromptAnswered`.
  The strip shows an inline card: "Let your squad see when you're training?" with **Turn on** and **Not now**. Both
  answers call `PUT /me/squad` with `{ …current, showTrainingNow, trainingPromptAnswered: true }`. Settings → Squad
  gets the switch. Turning it on makes the current window visible at once, because the pulse is computed on read.

## R9. Refresh and motion

- **Decision**: The page server-renders the first pulse (a failure is caught, and the strip is hidden). The client:
  - polls every 60 s while `document.visibilityState === "visible"`, through a Server Action (the browser never calls
    the API)
  - refetches immediately on `visibilitychange` to visible
  - refetches when the gym and activity save paths dispatch a `sf:saved` window event; the gym event carries
    `raidKg`, which shows "+x kg" for 2 s

  The ring fill and bar width use colour and width transitions only (no scale), and are disabled under
  `prefers-reduced-motion`.
