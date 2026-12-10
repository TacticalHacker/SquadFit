# Implementation Plan: Tick saves the set

**Branch**: `031-tick-saves-set` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/031-tick-saves-set/spec.md`

## Summary

Ticking, unticking or editing a ticked strength set saves the exercise for the day through the existing gym entry save, without a Save tap. A small client sync engine groups changes (about 800 ms), keeps one save in flight, and always sends the latest state; the drawer shows a quiet status; one summed toast and one page refresh happen when the drawer closes. Saves that can't reach the server keep the on-device draft, marked "not sent", and retry when the browser comes back online. No API, data or infra change: the decision rules (what triggers a save, what is sent, how results add up) are pure functions in `packages/shared/src/domain/gym-drawer.ts`, written test-first.

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node.js 24

**Primary Dependencies**: Next.js 16 App Router (Server Actions), React 19, zod; existing `@calci/shared` domain

**Storage**: Existing gym entry item (`USER#<sub>/ENTRY#<date>#<exerciseId>`), unchanged; on-device draft in `localStorage` (`sf:gymdraft:v1:...`) gains an optional `unsent` flag

**Testing**: Vitest (`packages/shared/test/gym-drawer.test.ts`)

**Target Platform**: Mobile Safari / Chrome on phones, desktop browsers

**Project Type**: Web application (Next.js front end + Lambda API in a pnpm monorepo)

**Performance Goals**: A tick reaches the server within about 1–2 s on a normal connection; at most one save per grouped change; one page refresh per drawer session

**Constraints**: Must work with no signal (no crash, nothing lost); the server stays the only place totals, PRs and points are computed (constitution V)

**Scale/Scope**: One squad of about 3 members, ~20 sets per session; 4 files changed in the web app, 1 domain module + tests

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Spec-driven | Spec 031 written; no open clarifications | Pass |
| II. Type safety | No new network contract; the existing `GymEntryPutSchema` / `GymSaveResultSchema` are reused; `GymDraftSchema` gains an optional field (zod) | Pass |
| III. Test-first domain | `autosaveFor`, `syncBody`, `mergeSaveResults` are pure and get failing tests first (one happy path + the rejections that matter) | Pass |
| IV. IaC | No infra change | Pass |
| V. Server-authoritative | Totals, PRs, league points, raid kg and done times still come from the server; the client only sums results for one toast | Pass |
| VI. Members-only visibility | "Training now" keeps its opt-in and 45-minute window; it simply starts at the real tick time | Pass |
| VII. Simplicity | No queue library, no service worker, no background sync; retry only while the drawer is open | Pass |

Post-design re-check: unchanged, all pass.

## Project Structure

### Documentation (this feature)

```text
specs/031-tick-saves-set/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── drawer-sync.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
packages/shared/
├── src/domain/gym-drawer.ts      # + autosaveFor, syncBody, mergeSaveResults
├── src/contracts/gym*.ts         # GymDraftSchema: optional `unsent`
└── test/gym-drawer.test.ts       # tests first

apps/web/src/
├── lib/gym-sync.ts               # new: useGymSync (group, one in flight, retry on `online`)
├── lib/gym-draft.ts              # saveDraft(..., { unsent }), isUnsent
├── lib/plain.ts                  # SYNC_COPY
├── components/gym-drawer.tsx     # tick saves, Done, status line, jump banner on synced entry
├── components/gym-screen.tsx     # onSynced (no refresh) + onSessionEnd (toast, emitSaved, refresh)
└── components/exercise-list.tsx  # "Not sent" label
```

**Structure Decision**: Existing monorepo layout; pure rules in `packages/shared/src/domain`, browser state in `apps/web/src/lib`, UI in `apps/web/src/components`. No `services/api` or `infra` change.

## Complexity Tracking

None.
