# Implementation Plan: Weekly Squad League

**Branch**: `026-weekly-squad-league` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/026-weekly-squad-league/spec.md`

## Summary

A weekly points league becomes the top of `/squad`. How it works:
- **Points**: derived by one pure function (`scoreWeek`) from per-member week facts, kept true by the existing write hooks (`safeRefresh`, `safeRefreshProtein`, `safeRefreshSteps` → `refreshLeague`).
- **Freeze, movement, titles**: derived lazily from the clock and stored values, with no scheduler.
- **Routes**: `GET /squad/boards` is replaced by `GET /squad/league` (no new routes).
- **Feed**: every workout day becomes one listed session card (reusing feature 016's day card), and PR cards stop.
- **Page**: the 7 monthly boards become a title race; the all-time records stay as a "Records" view.
- **Bodyweight**: moves to the member's own profile.

See [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node.js 24

**Primary Dependencies**: Next.js 16 App Router, Tailwind 4, zod, AWS SDK v3 (DynamoDB), lucide-react

**Storage**: DynamoDB single table: new `USER#<sub>/LEAGUE#<ws>` (gsi1 `LEAGUE#global#<ws>`), `LEAGUE#global/WEEK#<ws>`, `LEAGUE#global/TITLES#<month>`; new feed event ids (see [data-model.md](data-model.md))

**Testing**: Vitest, lean-test rule (constitution III): `league.test.ts` for `scoreWeek`, `rankLeague`/movement, `rivalPath`, `titleRace`; one handler test for hidden-member exclusion

**Target Platform**: AWS Lambda (arm64) + Amplify-hosted Next.js, mobile-first web

**Project Type**: web app monorepo (`apps/web`, `services/api`, `packages/shared`, `infra`)

**Performance Goals**: Squad page = same number of API calls as today (league replaces boards); the league read is 1 GSI query + profiles + stats batch; a write adds ≤ 2 item puts + 1 GSI query

**Constraints**: Api stack at 486/500 resources, so no new routes or functions. Squad timezone for week/month boundaries; member timezone for entry dates.

**Scale/Scope**: a few dozen members; weeks/titles are tiny records

## Constitution Check

| Principle | Status |
|---|---|
| I. Spec-driven | ✅ spec 026 with clarifications; nothing outside it |
| II. Type safety | ✅ new strict zod schemas in `contracts/league.ts`; pulse/me/feed/gym-save schemas extended |
| III. Test-first domain | ✅ `domain/league.ts` gets failing tests first (scoring caps, ranking + movement, rival path, title race); lean rule |
| IV. IaC / serverless | ✅ no new resources; one route path swapped, `write` grant added to that function |
| V. Server-authoritative, fair scoring | ✅ server computes points/ranks/freezes; formula + worked examples in the spec; no calorie points (nothing rewards overeating); client shows server figures only |
| VI. Visibility | ✅ ranks points only (allowed: "appears on its leaderboard … scores"); steps/protein points gated by the existing sharing switches; hidden members excluded; never kg/bodyweight. **Amendment 2.10.0** (clarifying, MINOR): "A weekly points league may rank members; points never come from absolute weight lifted, volume or bodyweight." |
| VII. Simplicity | ✅ facts-not-events storage, lazy freeze (raid precedent), reuse day cards and existing hooks; no scheduler |

Post-design re-check: all pass. No Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/026-weekly-squad-league/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/api.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
.specify/memory/constitution.md          # 2.10.0 league line
packages/shared/src/
├── domain/league.ts (+ .test.ts)        # NEW: scoreWeek, weekFacts, rankLeague, movement, rivalPath, titleRace, league week math
├── domain/squad.ts                      # PrDay.sessionsBefore
├── domain/boards.ts                     # buildSquadBoards removed (records + helpers kept)
├── contracts/league.ts                  # NEW: League*, Title ids
├── contracts/squad-boards.ts            # SquadBoardsSchema removed (Hall of Fame kept)
├── contracts/squad.ts                   # feed kinds + league/title fields
├── contracts/squad-pulse.ts             # league line
├── contracts/me.ts, gym.ts, squad-profile.ts  # badges, save result, crowns/titles
services/api/src/
├── lib/league-repo.ts                   # NEW
├── lib/league.ts                        # NEW: refreshLeague, safeRefreshLeague, ensureWeekFrozen, ensureTitlesAwarded, loadLeague
├── lib/squad-stats.ts                   # session items listed, PR items stopped, league prefixes kept, safeRefresh → league
├── lib/protein-events.ts, step-events.ts  # → league
├── lib/squad-repo.ts                    # listDay, unpost keeps listing
├── handlers/squad-league-get.ts         # NEW (replaces squad-boards-get.ts)
├── handlers/squad-feed-get.ts, squad-pulse-get.ts, me-get.ts, squad-member-get.ts
infra/lib/api-stack.ts                   # /squad/boards → /squad/league
infra/scripts/admin.ts                   # league-backfill, migrate-sessions
apps/web/src/
├── app/(app)/squad/page.tsx             # new order
├── app/(app)/squad/league/page.tsx      # NEW past weeks + closed week
├── app/(app)/squad/records/page.tsx     # NEW (Hall of Fame moved)
├── app/(app)/squad/boards/              # removed
├── components/league-board.tsx, rival-card.tsx, title-race.tsx, league-badges.tsx  # NEW
├── components/avatar.tsx                # crown via context
├── components/squad-feed.tsx            # session + league cards
├── components/squad-strip.tsx, gym-screen.tsx  # league line, toast
├── components/member-profile.tsx        # crowns, titles, own bodyweight card
├── app/(app)/squad/weight/page.tsx      # squad view only for sharers
└── lib/plain.ts                         # LEAGUE_COPY and formatters
```

**Structure Decision**: existing monorepo layout; the league is one shared domain module, one API lib + repo, one handler replacing the boards handler.

## Complexity Tracking

None.
