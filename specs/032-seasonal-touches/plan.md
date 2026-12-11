# Implementation Plan: Seasonal touches (December / New Year)

**Branch**: `032-seasonal-touches` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/032-seasonal-touches/spec.md`

## Summary

Make the signed-in app feel like Christmas and New Year month, in gold only, and fix the chrome around it.
One pure, tested rule, `seasonFor(date)`, gives the phase (Christmas 1–26 Dec, New Year 27 Dec – 1 Jan) and
the greeting kind from the member's profile-timezone date, decided on the server. The header gets twinkling
gold string lights along its bottom edge and a gold `TreePine` / `Sparkle` mark after the wordmark; a
4-second gold snowfall plays once per device per day; both Workouts tabs show a personal, dismissible
greeting with emoji under the day nav. The same change ships audit fixes A1 (one chrome surface), A3 (one
press colour, shared class), A4 (browser theme colour) and A6 (header-shaped loading placeholder). Web
only: no API, data, MCP or infra change. See [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), Node.js ≥ 24

**Primary Dependencies**: Next.js 16 App Router (Cache Components), React, Tailwind CSS 4, lucide-react 1.73 (`TreePine`, `Sparkle`, `Snowflake`, `X`)

**Storage**: None on the server; two device-only `localStorage` flags (greeting hidden, snowfall seen)

**Testing**: Vitest (`packages/shared/test/season.test.ts` only)

**Target Platform**: Web (phones first, light + OS dark mode), deployed on AWS Amplify Hosting

**Project Type**: Web application in the existing monorepo (`apps/web` + `packages/shared`)

**Performance Goals**: No extra requests; CSS-only animation (opacity/transform) on ≤ ~50 small elements;
no layout shift from the touches or the loading placeholder; the snowfall never blocks a tap

**Constraints**: Theme tokens only (gold `--accent` for every seasonal mark; no red/green, gradients, glows,
blur, scale motion); reduced motion respected; "today" from the profile timezone (constitution V); the
emoji / tree / twinkle / snowfall exception applies to this season only (spec Clarifications)

**Scale/Scope**: 1 domain file + test, 3 new components, ~7 edited web files, wording in `plain.ts`, CSS keyframes

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|---|---|---|
| I. Spec-Driven Delivery | ✅ | Spec 032, three clarifications resolved; nothing outside it. |
| II. End-to-End Type Safety | ✅ | No network shape changes; `Season` types exported from `@calci/shared`. |
| III. Test-First Domain Logic | ✅ | `seasonFor` (day-boundary math) gets failing tests first; lean: 7 dates, no UI tests. |
| IV. IaC, Serverless | ✅ | No AWS resources touched. |
| V. Server-Authoritative | ✅ | Phase and greeting decided on the server from the profile timezone (`localDate`, `view.today`); never UTC or the device clock. No effect on scores or streaks. |
| VI. Members-Only Visibility | ✅ | The greeting uses only the member's own display name, shown only to them; nothing new reaches other members or anonymous visitors. |
| VII. Simplicity | ✅ | No setting, no admin control, no new dependency; CSS animation, existing storage pattern. |

Theme rules (CLAUDE.md, not the constitution): the emoji-in-copy, tree icon, twinkle and snowfall are an
agreed one-season exception, recorded in the spec and audit.

Post-design re-check (after Phase 1): unchanged, all ✅. No Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/032-seasonal-touches/
├── spec.md
├── audit.md             # UI audit that led to the spec
├── plan.md              # This file
├── research.md          # Phase 0
├── data-model.md        # Phase 1 (derived season + device flags; no server data)
├── quickstart.md        # Phase 1
├── contracts/ui.md      # Phase 1 (internal UI/domain interfaces)
├── checklists/requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
packages/shared/
├── src/domain/season.ts              # NEW: seasonFor(date) → { phase, greeting }
├── src/index.ts                      # export ./domain/season
└── test/season.test.ts               # NEW: 7 boundary dates

apps/web/src/
├── app/globals.css                   # sf-twinkle, sf-snow, sf-fade-out keyframes; .twinkle; reduced-motion .snow-still
├── app/layout.tsx                    # viewport.themeColor light/dark (A4)
├── app/(app)/layout.tsx              # season in Shell: mark, SeasonLights, SeasonSnow; chromeButtonClass; ShellSkeleton (A3, A6)
├── app/(app)/workouts/gym/page.tsx   # SeasonGreeting under DayNav (today only)
├── app/(app)/workouts/page.tsx       # same on Activities; also reads username
├── components/season-lights.tsx      # NEW (server): gold dot row, staggered twinkle
├── components/season-snow.tsx        # NEW (client): once-a-day gold snowfall (sf:snow:v1:…)
├── components/season-greeting.tsx    # NEW (client): dismissible greeting (sf:season:v1:…)
├── components/nav-links.tsx          # BottomNav bg-paper (A1)
├── components/form-bits.tsx          # chromeButtonClass (A3)
└── lib/plain.ts                      # SEASON_COPY, seasonGreetingText

CLAUDE.md                             # "Seasonal touches (feature 032)" section incl. the one-season theme exception
```

**Structure Decision**: Existing monorepo layout. Pure rule in `packages/shared/src/domain` (constitution
III), rendering in `apps/web`. No `services/api` or `infra` changes.

## Complexity Tracking

None.
