# Data Model: Tick saves the set

No server data changes. The gym entry item, its sets (`completed`, `doneAt`, `equipment`, `oneArm`) and `GymSaveResult` are unchanged.

## On-device draft (`GymDraft`, `sf:gymdraft:v1:<username>:<date>:<exerciseId>`)

| Field | Change | Meaning |
|---|---|---|
| `v`, `savedAt`, `baseUpdatedAt`, `state` | unchanged | as feature 006 FR-023 |
| `unsent` | **new**, optional boolean | `true` when an automatic save could not reach the server; the list shows "Not sent" and opening the exercise sends it. Absent = an ordinary unsaved draft ("Draft"). |

Older drafts without the field parse as before.

## Drawer sync state (browser memory only, per open drawer)

| Field | Meaning |
|---|---|
| `status` | `idle` → `saving` → `saved`; `unsent` after a NETWORK failure; `refused` after any other failure (stops automatic saves) |
| `lastSentBody` | JSON of the last body the server accepted; a body equal to it is not sent again |
| `inFlight` / `again` | one save at a time; `again` sends once more with the latest state when the current one returns |
| `session` | `GymSaveResult[]` reduced with `mergeSaveResults`, shown once on close |

## Pure functions (`packages/shared/src/domain/gym-drawer.ts`)

- `autosaveFor(prev: DrawerState, next: DrawerState, action: DrawerAction): boolean` — R3.
- `syncBody(state: DrawerState)` — R4.
- `mergeSaveResults(a: GymSaveResult | null, b: GymSaveResult): GymSaveResult` — R5 merge rules.
