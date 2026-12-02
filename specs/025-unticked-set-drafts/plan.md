# Implementation Plan: Catch unticked sets

**Branch**: `025-unticked-set-drafts` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/025-unticked-set-drafts/spec.md`

## Summary

Unticked sets become drafts that count toward nothing. To get there:
- `gymTotals` counts minutes and calories per ticked set (volume already did), and the muscle map follows.
- The gym drawer tracks which rows the member touched. Untouched prefills are never saved. Leaving with edited, unticked rows opens a "N sets not ticked" sheet (Mark done / Keep as draft / Discard).
- The Gym list labels draft sets in amber.
- `GET /workouts/gym` returns `earlierDrafts` for a once-per-device morning line.
- The existing volume backfill also rewrites minutes and calories.

No new routes, items or infrastructure. See [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node.js 24

**Primary Dependencies**: Next.js 16 App Router, Tailwind 4, zod, AWS SDK v3 (DynamoDB), lucide-react

**Storage**: DynamoDB single table (existing gym entry items; no new keys)

**Testing**: Vitest (lean-test rule, constitution III)

**Target Platform**: AWS Lambda (arm64) + Amplify-hosted Next.js, mobile-first web

**Project Type**: web app (monorepo: `apps/web`, `services/api`, `packages/shared`, `infra`)

**Performance Goals**: today's Gym view adds one range query (2 days); no new requests from the browser

**Constraints**: Api stack at 486/500 CloudFormation resources, so no new routes. Member timezone for "today".

**Scale/Scope**: a few dozen members; the migration scans every member's entries once

## Constitution Check

| Principle | Status |
|---|---|
| I. Spec-driven | ✅ spec 025, no behaviour outside it |
| II. Type safety | ✅ `earlierDrafts` added to `GymViewSchema` (zod, both ends) |
| III. Test-first domain | ✅ tests first for `gymTotals` (ticked-only), `pendingCount`/`resolveDrawer`, `draftSetsByDay`. No UI tests (lean rule). |
| IV. IaC / serverless | ✅ no infra change |
| V. Server-authoritative | ✅ server recomputes totals from sets; client preview uses the same `gymTotals`; "today" from profile timezone |
| VI. Visibility | ✅ drafts and `earlierDrafts` are owner-only; squad/public/MCP responses unchanged |
| VII. Simplicity | ✅ reuses `completed: false`, the existing backfill and route |

Post-design re-check: unchanged, all pass.

## Project Structure

### Documentation (this feature)

```text
specs/025-unticked-set-drafts/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/gym-view.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
packages/shared/src/
├── domain/gym.ts              # gymTotals: minutes/calories ticked-only
├── domain/gym-drawer.ts       # DrawerRow.touched, pendingCount, resolveDrawer
├── domain/muscle-map.ts       # ticked sets only
├── domain/gym-drafts.ts       # NEW draftSetsByDay
└── contracts/gym.ts           # GymViewSchema.earlierDrafts
services/api/src/
├── lib/gym-view-loader.ts     # earlierDrafts for today
└── lib/mcp/writes.ts          # tool description
apps/web/src/
├── components/bottom-sheet.tsx    # onBeforeClose
├── components/gym-drawer.tsx      # prompt sheet, Save path, locked rows
├── components/exercise-list.tsx   # "N not ticked" label, ticked-only summary
├── components/gym-screen.tsx      # morning review line
├── lib/draft-review.ts            # NEW once-per-device marker
└── lib/plain.ts                   # wording
infra/scripts/
├── gym-volume.ts              # also minutes/calories (skip aiNote)
└── admin.ts                   # help text
```

**Structure Decision**: existing monorepo layout; one new pure domain file and one small web lib.

## Complexity Tracking

None.
