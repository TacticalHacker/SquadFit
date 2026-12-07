# Implementation Plan: Squad Programs

**Branch**: `027-squad-programs` | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/027-squad-programs/spec.md`

## Summary

Admins publish time-boxed **programs** (the first is the 30-Day Lean Cut). Members join with one private goal. Whether each day counts is derived from the logs members already keep.

- **Lifecycle**: program status comes from the clock on every read, as with raids (no scheduler).
- **Counting** is pure (`domain/program.ts`). It is kept true by the existing write hooks: every gym, activity, food, step and target write already ends in `safeRefreshLeague`, and `safeRefreshProgram` is added next to it. Each refresh rebuilds the member's membership item (`counted` dates, milestones, cleared) for the edit window.
- **Reads**: the squad card is one gsi query over memberships. The caller's own open checks, weekly summaries, goal progress and hints are computed on read from their own logs.
- **Routes**: 5 new routes ride on the existing `squad-raids` and `admin-raids` functions (Api stack 486 → 496 of 500).
- **Workouts**: the strip gets the program line through the existing `GET /squad/pulse`.

See [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node.js 24

**Primary Dependencies**: Next.js 16 App Router, Tailwind 4, zod, AWS SDK v3 (DynamoDB), lucide-react

**Storage**: DynamoDB single table, new items:
- `PROGRAM#<id>/META` (gsi1 `SQUADPROGRAMS#global`)
- `USER#<sub>/PROGRAM#<id>` membership (gsi1 `PROGRAMMEMBERS#<id>` while joined)
- feed events `prog#<id>#joined|d7|d14|cleared`

Details in [data-model.md](data-model.md).

**Testing**: Vitest, lean-test rule (constitution III):
- `program.test.ts`: status, windows and targets, day checks, merge and milestones, validation and locks, weekly summary, hints
- handler tests: join rules and hidden-member privacy on the card
- stack test: route count

**Target Platform**: AWS Lambda (arm64) + Amplify-hosted Next.js, mobile-first web

**Project Type**: web app monorepo (`apps/web`, `services/api`, `packages/shared`, `infra`)

**Performance Goals**:
- Squad page: +1 API call (`GET /squad/program`).
- Workouts: no extra call (the pulse carries the line).
- Write hook: +1 query, ≤ 3 range reads over the 3-day edit window and ≤ 1 put, only for members in a live or settling program; otherwise 1 query.

**Constraints**:
- Api stack at 486/500: at most 5 new routes, no new functions. A stack split is needed before the next route-adding feature.
- Squad timezone for program status; member timezone for day results.
- Never log goals, weights, counted days or names.

**Scale/Scope**: a few dozen members, ≤ 1 live + 3 upcoming programs, ≤ 60-day programs

## Constitution Check

| Principle | Status |
|---|---|
| I. Spec-driven | ✅ spec 027 with 5 clarifications; nothing outside it |
| II. Type safety | ✅ new strict zod schemas in `contracts/program.ts`; pulse, feed, member-profile and gym-save schemas extended |
| III. Test-first domain | ✅ `domain/program.ts` gets failing tests first, including the spec's 6 worked examples; lean rule |
| IV. IaC / serverless | ✅ no new functions or tables; 5 routes on existing integrations (stack test asserts ≤ 500) |
| V. Server-authoritative, fair scoring | ✅ server derives counted days, cleared, hints. Counting rule and worked examples are in the spec. Calories never decide a check, so overeating earns nothing. Member-local days. |
| VI. Visibility | ⚠️ → ✅ with **amendment 2.11.0** (MINOR). A program may show, to signed-in members only, for each member visible on the leaderboard: that they joined, counted-day count, whether today counted, milestones and cleared, in join order and never ranked. Hidden members appear only in unnamed counts. The counted yes/no is derived from food, workouts and steps whatever the member's nutrition and step sharing settings, and reveals no other food or step figure. Goal, weight, weight change, food and calories are never shown to others. Weight change may appear only on the member's own share image when they turn it on. |
| VII. Simplicity | ✅ copies the raid lifecycle and league refresh patterns; stickers live on the membership item (no new item type); one program shape for every future program |

Post-design re-check: all pass. Complexity Tracking has one entry (routes multiplexed onto existing functions).

## Project Structure

### Documentation (this feature)

```text
specs/027-squad-programs/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/api.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
.specify/memory/constitution.md               # 2.11.0 programs line in VI
packages/shared/src/
├── domain/program.ts (+ program.test.ts)     # NEW: programStatus, memberWindow, clearTarget, dayResult, openChecks,
│                                              #      mergeCounted, milestoneChanges, validateProgram, lockedProgramChanges,
│                                              #      canJoin, programWeeks, weekSummary, goalProgress, programHint, sessionTrend
├── domain/foods.ts                            # +4 staples (paneer bhurji, palak paneer, veg kootu/kurma, cucumber-carrot salad); roti name adds "chapathi"
├── contracts/program.ts                       # NEW: Program*, ProgramCard, ProgramPage, Join/Leave, Admin input
├── contracts/squad.ts                         # feed kinds program_joined | program_milestone | program_cleared
├── contracts/squad-pulse.ts                   # program line
├── contracts/squad-profile.ts                 # program + programsCleared on member profile
├── contracts/gym.ts                           # GymSaveResult.program
services/api/src/
├── lib/program-repo.ts                        # NEW: program + membership items
├── lib/program.ts                             # NEW: refreshProgram / safeRefreshProgram, loadProgramCard, loadProgramPage, join/leave
├── lib/program-admin.ts                       # NEW: create/edit/publish/cancel/delete (validate + locks)
├── lib/squad-stats.ts                         # safeRefresh → safeRefreshProgram; feed diff keeps "prog#"
├── lib/protein-events.ts, step-events.ts      # call safeRefreshProgram next to safeRefreshLeague
├── lib/deps.ts, test/fakes.ts                 # programs repo
├── lib/mcp/tools.ts                           # get_full_context.program
├── handlers/squad-program-get.ts              # NEW (dispatched from squad-raids.ts)
├── handlers/me-program-put.ts                 # NEW (dispatched from squad-raids.ts): join / change goal / leave
├── handlers/admin-programs-*.ts               # NEW (dispatched from admin-raids.ts)
├── handlers/squad-pulse-get.ts                # + program line
├── handlers/squad-member-get.ts               # + program, programsCleared
├── handlers/squad-feed-get.ts                 # describe program feed kinds
infra/lib/api-stack.ts                         # 5 routes on squadRaidsMore / adminRaidsIntegration
infra/test/stacks.test.ts                      # resource count ≤ 500
apps/web/src/
├── components/program-card.tsx                # NEW: upcoming/live/ended card (+ avatars, showed-up marks)
├── components/program-join-sheet.tsx          # NEW: goal picker, protein target confirm, "Use the program's targets"
├── components/program-calendar.tsx            # NEW: window calendar (counted filled, others blank)
├── components/program-week.tsx                # NEW: weekly summary + hint
├── components/program-finale.tsx              # NEW: finale + share (share-render template "program")
├── components/admin-programs.tsx              # NEW: list + form with live preview
├── components/squad-strip.tsx                 # program line
├── components/feed-*.tsx                      # program cards
├── app/(app)/squad/page.tsx                   # ProgramCard after RivalCard
├── app/(app)/squad/programs/[programId]/page.tsx  # NEW program page
├── app/(app)/settings/admin/programs/...      # NEW list / new / [id]
├── server/actions/programs.ts                 # NEW join/leave/goal + admin actions
├── lib/plain.ts                               # PROGRAM_COPY + formatters
└── lib/share-render.ts                        # program finale template
```

**Structure Decision**: same monorepo layout as features 021 and 026. Pure rules in `packages/shared/src/domain`; thin handlers dispatched from the two existing raid functions; the web app reads through Server Actions and Server Components only.

## Complexity Tracking

| Deviation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Member and admin program routes served by the raid functions (dispatch on `routeKey`) | Api stack is at 486/500 CloudFormation resources; a new function costs ~7 | Splitting the Api stack now is a large, risky infra change for one feature. It is recorded as a prerequisite for the next route-adding feature. |
