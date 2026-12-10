# Contract: gym drawer sync (client)

No network contract changes. This is the behavioural contract between the gym drawer, `GymScreen` and the sync engine.

## Network (unchanged)

- `saveGymEntry(date, exerciseId, body)` → `GymEntryActionResult` (`GymEntryPutSchema` in, `GymSaveResultSchema` out).
- Called only through `send()`; a transport failure returns `{ ok: false, code: "NETWORK", error }`.

## `useGymSync(options)` (`apps/web/src/lib/gym-sync.ts`)

Input: `date`, `exerciseId`, `username`, `enabled` (false on locked days and for cardio), `baseUpdatedAt`, `onSynced(result)`, `onRefused(fail)`.

Returns:

| Member | Behaviour |
|---|---|
| `schedule(state)` | Starts or restarts the 800 ms timer for this state |
| `flush(state)` | Sends now (or after the current save) and returns without waiting |
| `status` | `idle | saving | saved | unsent | refused` |
| `session()` | Merged `GymSaveResult` of this drawer's successful saves, or null |
| `latestEntry` | The last `entry` the server returned (for the jump banner and Looks right) |

Guarantees: one save in flight; the final stored body equals the last scheduled or flushed state's `syncBody`; on NETWORK the draft is written with `unsent: true` immediately and retried on `online` / visible while mounted; on any other failure no further automatic saves.

## `GymScreen` callbacks

- `onSynced(result)`: replace that exercise's `entry`, `summary`, `editable`. No toast, no refresh.
- `onSessionEnd(merged | null)`: when non-null, show `prToast` / `leagueToast` / `programToast` from the merged result, `emitSaved({ raidKg })`, `router.refresh()` once.

## Drawer UI

- Strength: main button **Done**; status line above it: "Saving…", "Saved", or "Not sent yet, kept on this phone" (`SYNC_COPY`), at a fixed height so the button never moves.
- Cardio: unchanged (**Save**).
- List: an exercise whose draft has `unsent` shows **Not sent**; other drafts keep **Draft**.
