# Implementation Plan: Squad on the Workouts Screen

**Branch**: `023-squad-workouts-strip` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `specs/023-squad-workouts-strip/spec.md`

## Summary

A `SquadStrip` client component sits under `DayStrip` on both Workouts tabs when the viewed date is today. It is
fed by one new route, `GET /squad/pulse`, served by the existing `squad-raids` function (no new Lambda). The route
reads every profile (one GSI query), every member's `SQUADSTATS` (one batch get), the raids and the live raid's
contributions, and returns visible members in strip order with `trainedToday` / `trainingNow`, plus the live raid's
pace. Everything it needs is derived on write by the existing stats rebuild:

- `SQUADSTATS.lastWorkoutDate` (latest workout day) answers "trained today"
- `SQUADSTATS.lastDone = { at, date }`, the latest qualifying save. That is the latest `doneAt` of a ticked strength
  set, or the `createdAt` of a cardio or activity entry, on the entry's own date. It answers "training now" and the
  strip order.
- Each set gets a server-set `doneAt` when it is newly ticked, which `saveGymEntry` keeps across edits. Edits and
  backfills therefore never restart the window.
- Raid contributions gain `dayKg` (raw kg per raid day), so "kg today" and today's target are pure functions.

The raid card replaces its "You:" line with an unranked contributor list (first-contributed order) and a
"N members still to contribute" count. Stored gym volume now counts ticked sets only. A re-runnable operator
command (`pnpm admin gym volume-backfill`) fixes old entries. "Show squad when I'm training" is a new squad
setting (default off). The strip shows a one-time prompt when the pulse says `askTrainingNow`.

## Technical Context

**Language/Version**: TypeScript 5 (ESM), Node.js Lambda runtime
**Primary Dependencies**: Next.js 16 App Router + Tailwind 4 (web), zod (contracts), AWS SDK v3 DynamoDB document client, CDK
**Storage**: DynamoDB single table: new attributes only (no new item types)
**Testing**: vitest (shared domain test-first, handler tests with fakes, lean per constitution III)
**Target Platform**: AWS Lambda behind HTTP API (ap-south-1), Amplify-hosted Next server
**Project Type**: web app + serverless API + shared package
**Performance Goals**: pulse = 4 DynamoDB reads + avatar signing; own save visible in the strip in < 2 s (refresh after the save resolves)
**Constraints**: Api stack at 484/500 resources: the route joins `squad-raids` (+2–3 resources). No server cache (see research R4). Never log saves, sets, weights, names or times.
**Scale/Scope**: one squad of tens of members; polling every 60 s per open Workouts tab

## Constitution Check

| Principle | Status |
|---|---|
| I. Spec-driven | Pass: spec → clarify (3 answers) → plan via Spec Kit. |
| II. End-to-end types | Pass: strict `SquadPulseSchema` in `contracts/squad-pulse.ts`, parsed by the handler and `apiFetch`; `RaidCardSchema` extended. |
| III. Test-first domain logic | Pass: pure `domain/squad-pulse.ts` (order, trained/training-now, line wording inputs), `raidToday` / `raidDayTarget` in `domain/raid.ts`, `stampDoneAt` in `domain/gym.ts`, `gymTotals` change: tests first, lean. |
| IV. IaC, serverless | Pass: one route added on an existing function in `api-stack.ts`. |
| V. Server-authoritative | Pass: today, the 45-minute window, today's target and all kg come from the server clock and stored data; `doneAt` is set only by the server. The client never sends it. |
| VI. Members-only visibility (2.9.0) | Pass: only visible members; trained-today, training-now (opt-in, default off), no save times in responses (order only); contributor list unranked in first-contributed order, unnamed non-contributor count; hidden/removed = "Others". Amended 2026-12-01 for this feature. |
| VII. Simplicity | Pass: no new items, no cache, no websocket, no scheduler; derived on write by the existing rebuild. |

Post-design re-check: passes.

## Project Structure

### Documentation (this feature)

```text
specs/023-squad-workouts-strip/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/api.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
packages/shared/src/
├── contracts/squad-pulse.ts        # SquadPulseSchema (new)
├── contracts/squad.ts              # SquadSettings + showTrainingNow, trainingPromptAnswered input
├── contracts/raid.ts               # RaidCard.split segments + todayKg, stillToContribute; RaidCard.today
├── domain/squad-pulse.ts           # TRAINING_NOW_MINUTES, memberPulse, orderPulse (new)
├── domain/squad.ts                 # stats lastWorkoutDate, lastDone
├── domain/gym.ts                   # gymTotals ticked-only volume, stampDoneAt
└── domain/raid.ts                  # raidContribution dayKg, raidToday, raidDayTarget
services/api/src/
├── handlers/squad-pulse-get.ts     # GET /squad/pulse (logic)
├── handlers/squad-raids.ts         # + dispatch "GET /squad/pulse"
├── handlers/squad-raid-get.ts      # card: still-to-contribute, today kg
├── lib/gym-save.ts                 # stampDoneAt before put
├── lib/raid-refresh.ts / raid-repo.ts / raid-view.ts  # dayKg stored, today figures
├── lib/profile-repo.ts             # showTrainingNow, trainingPromptAnswered
└── handlers/me-squad-put.ts        # accepts the new fields
infra/lib/api-stack.ts              # route on squadRaidsFn
infra/scripts/admin.ts              # gym volume-backfill
apps/web/src/
├── components/squad-strip.tsx      # avatars, training line, raid pace, prompt, polling (new)
├── components/raid-split-bar.tsx   # min 4 px segments, compact variant
├── components/raid-card.tsx        # contributor list + count replaces "You:" line
├── components/settings-*.tsx       # "Show squad when I'm training"
├── lib/plain.ts                    # PULSE_COPY, trainedLine, trainingNowLine, raidTodayLine, stillToContribute
├── lib/saved-event.ts              # tiny "sf:saved" window event (new)
├── server/actions/squad.ts         # loadSquadPulse, answerTrainingPrompt
└── app/(app)/workouts{,/gym}/page.tsx, app/(app)/squad/today/page.tsx (member anchors), squad raid card anchor
```

**Structure Decision**: existing monorepo layout (web + api + shared + infra); no new packages.

## Complexity Tracking

None.
