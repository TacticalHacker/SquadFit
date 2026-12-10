# Quickstart: Tick saves the set

## Prerequisites

`pnpm install`, a dev stage deployed (`pnpm deploy:dev`) or the API URL in `apps/web/.env.local`, and two member accounts (`pnpm admin create-user`). Member A has **Show squad when I'm training** on.

## Automated

```sh
pnpm --filter @calci/shared exec vitest run test/gym-drawer.test.ts   # autosaveFor, syncBody, mergeSaveResults
pnpm check
```

## Manual (phone or narrow browser)

1. `pnpm dev`, sign in as A, open **Gym**, open an exercise with last session's sets.
2. Tick set 1. Within ~1 s the status reads **Saved**; reload the page: set 1 is ticked and counted. (US1)
3. Tick sets 2 and 3 quickly, then **Done**: one toast appears; the day totals and week strip update once. (US1, US3)
4. Sign in as B in another browser: A shows as trained today and training now within 60 s. (US2) Verified in code (T010): each automatic save runs `stampDoneAt` (`services/api/src/lib/gym-save.ts`) and then `safeRefresh`, which rebuilds `SQUADSTATS.lastDone` from the new `doneAt` (`buildMemberStats` → `latestQualifyingSave`) in the same request; the 60 s bound is B's squad strip poll (`POLL_MS`).
5. Devtools → Network → Offline. Open another exercise, tick a set: status reads **Not sent yet, kept on this phone**; no error page. Go online: it changes to **Saved** without a tap. (US4)
6. Offline again, tick a set, close the drawer: the row shows **Not sent**. Go online and open it: it sends. (US4)
7. Cardio: change minutes; nothing is sent until **Save**. (FR-007)
8. A day older than the edit window: ticking is disabled; nothing is sent. (FR-014)
