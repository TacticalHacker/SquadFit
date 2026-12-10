# Research: Tick saves the set

## R1. Reuse the existing gym entry save

- **Decision**: Every automatic save is the existing `PUT /workouts/gym/entries/{date}/{exerciseId}` with the full set list (`saveGymEntry` Server Action). No new route.
- **Rationale**: The handler already validates, classifies equipment, stamps `doneAt` per newly ticked set (`stampDoneAt`, by index), recomputes totals and runs squad stats, league, raid and program refreshes. A full put is idempotent, so "latest state wins" only needs ordered sends.
- **Alternatives**: A per-set PATCH route (rejected: new contract, new function budget in the Api stack, and partial writes would need their own merge rules).

## R2. Ordering and grouping on the client

- **Decision**: One sync engine per open drawer: a change that needs saving starts an 800 ms timer; when it fires, if no save is in flight the current body is sent; if one is in flight, a follow-up is marked and sent when it returns. Before sending, the body is compared with the last body the server accepted; equal bodies are skipped.
- **Rationale**: One in-flight save guarantees the server receives bodies in screen order, so the last stored state equals the last screen state. 800 ms merges double ticks and stepper bursts while feeling immediate.
- **Alternatives**: Conditional writes on `updatedAt` (rejected: a lost race would need a reload mid-set; the full put plus ordering is enough for one member's own data). No grouping (rejected: one save per stepper tap on a ticked set).

## R3. What triggers a save

- **Decision**: `toggleDone` on any row, and `weight` / `setWeight` / `reps` / `setReps` on a row that is ticked after the action. Everything else (unticked edits, equipment chip, add/remove set, cardio fields) does not.
- **Rationale**: Spec FR-001–FR-003. Untouched prefills never leave the phone; unticked edits stay local until a tick, Done, or the 025 prompt.

## R4. What is sent

- **Decision**: `syncBody(state) = drawerToBody(resolveDrawer(state, "draft"))`: ticked rows plus the member's own unticked rows as draft sets; untouched prefills dropped.
- **Rationale**: Identical to feature 025's "Keep as draft", so saved draft sets keep behaving as today.

## R5. Feedback and refresh

- **Decision**: Each successful save calls `onSynced(result)` in `GymScreen`, which only replaces that exercise's entry and the day summary in local state. When the drawer closes, `onSessionEnd(merged)` shows one toast (`mergeSaveResults`), emits the raid "+x kg" event and calls `router.refresh()` once.
- **Rationale**: FR-008–FR-010. A refresh per tick would refetch the gym view, summary, coach note and pulse on every set.
- **Merge rules**: PRs, streak days, entry volume and `editable` from the last result; league `added` and raid kg summed; league rank from the last result with `rankChanged` true if any save changed it; program from the last result that `newlyCounted` it, else none.

## R6. No signal

- **Decision**: Calls go through `send()` (already on this branch): a request that never reaches the server returns `{ ok: false, code: "NETWORK" }`. The engine then writes the drawer state to the on-device draft at once with `unsent: true`, shows "Not sent yet, kept on this phone", and listens for the window `online` event (plus `visibilitychange` to visible) to retry while the drawer is open. On a successful save the draft is cleared.
- **Rationale**: FR-011, FR-012; no service worker or background sync (constitution VII).
- **Opening an exercise whose draft is `unsent`**: the drawer starts from the draft (existing rule) and schedules one send right away.

## R7. Other refusals

- **Decision**: Any `{ ok: false }` with a code other than `NETWORK` stops automatic saves for this drawer and shows the message; `DAY_LOCKED` also locks the drawer (existing behaviour).

## R8. Jump hold banner

- **Decision (revised during implementation)**: Keep the existing rule: the "Unusual jump" banner shows only for a saved entry with `jumpFlag` while nothing has changed in this drawer (`!state.dirty`), and **Looks right** uses that entry's `updatedAt`.
- **Rationale**: A full gym save never keeps `jumpConfirmedAt` (feature 010), so confirming mid-session would be undone by the next tick's save. Showing the banner only when the drawer opens on a saved, flagged entry keeps the 019 flow exactly as before: confirm on reopen; a later edit re-evaluates, as it always did.

## R9. Closing with a change still waiting

- **Decision**: Closing (Done, swipe, Escape, the 025 prompt) flushes immediately and does not wait for the reply; the reply is handled by `GymScreen` callbacks, which outlive the drawer. If it fails, the draft is already saved with `unsent: true`, so the list shows "Not sent".
