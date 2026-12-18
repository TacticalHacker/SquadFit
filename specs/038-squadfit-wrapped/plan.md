# Implementation Plan: SquadFit Wrapped 2026 (Ghost race + Roast mode)

**Branch**: `038-squadfit-wrapped` | **Date**: 2026-12-18 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/038-squadfit-wrapped/spec.md`

## Summary

A year-in-review story at `/wrapped`, open 30 Dec 2026 – 31 Jan 2027 (squad timezone), built entirely on read from
data that already exists.

- **Race**: each visible member's weekly workout days come from their `SQUADSTATS.weeks` (one batch get, as pulse and
  the league do). Running totals, places, leaders, lead changes, captions, "Your race", lanes and share dots are pure
  shared functions (`domain/wrapped.ts`). The server's places and totals are authoritative; the browser only replays
  them.
- **Roasts**: six pure rules over the caller's own entries for the period (one range query), returned as a strict union
  with typed figures. Wording is in `plain.ts`.
- **Route**: `GET /squad/wrapped` rides on the existing `squad-raids` function (+1 resource, about 399/500).
  `GET /squad/pulse` gains `wrappedOpen`, which drives the `/squad` card and the Workouts strip line with no new request.
- **Web**: `/wrapped` is its own segment outside `(app)` (full screen, forced dark via a `.theme-dark` token class,
  own error boundary, dark `themeColor`). A client story player holds the cards; the race animates with CSS transforms.
  The share image is drawn by a new `drawWrapped` (other runners as unnamed dots spaced by place) and shared through
  the program-finale flow.
- **Phone-only state**: `sf:wrapped:seen:v1:<username>` (card → replay row, strip line off) and
  `sf:wrapped:roast:v1:<username>` (opt-in only while unset; "off" sticks; a "Turn roasts on" link on the share card).
- **Testing the way in before launch**: a dev-stage-only `WRAPPED_OPENS_ON` env var on `squad-raids` moves the opening
  date, so the 28 Dec device test sees the `/squad` card and strip line on dev. Prod can't be overridden (stack test).
  Plus a live check on prod just after 00:00 on 30 Dec.

See [research.md](research.md) (R1–R15), [data-model.md](data-model.md), [contracts/api.md](contracts/api.md),
[quickstart.md](quickstart.md).

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node.js 24

**Primary Dependencies**: Next.js 16 App Router, Tailwind 4, zod, AWS SDK v3 (DynamoDB), lucide-react, `next/font`
(IBM Plex Sans 700, Wrapped only). No new packages.

**Storage**: DynamoDB single table. **No new items.** Reads: `listCommunity`, `SQUAD#global/SETTINGS`,
`SQUADSTATS` batch get, the caller's `ENTRY#` range for the period. Browser `localStorage` for the two phone flags.

**Testing**: Vitest, lean-test rule (constitution III):
- `packages/shared/src/domain/wrapped.test.ts`: period and clamp, window edges, race/ties/lead changes, caption
  priority, gap, comeback, lanes, share dots, every roast's fire/no-fire boundary.
- `services/api/test/squad-wrapped-get.test.ts`: window and admin preview, hidden caller/member privacy, roasts own-only,
  the dev open-date override.
- `services/api/test/squad-pulse.test.ts`: one case for `wrappedOpen` (window edges, override).
- `infra/test/stacks.test.ts`: one case: only dev's `squad-raids` has `WRAPPED_OPENS_ON`; prod config has none. Budget
  check unchanged (≤ 500).
- No UI, copy or styling tests.

**Target Platform**: AWS Lambda (arm64) + Amplify-hosted Next.js; phones first (iPhone Safari 402 × 874, Galaxy S25
Chrome 360 × 780).

**Project Type**: web app monorepo (`apps/web`, `services/api`, `packages/shared`, `infra`)

**Performance Goals**:
- `/wrapped`: one API call. Server work: 1 community query, 1 settings get, 1 batch get (≤ ~20 stats items), 1 paged
  range query of about 6 weeks of the caller's entries. First card under 2 s on 4G (SC-004).
- `/squad` and Workouts: no extra request (the flag rides on the pulse they already fetch).
- Race at 60 fps on mid-range phones: composite-only transforms (`translateX` with container query units).

**Constraints**:
- Api stack 398/500: one route, no new function.
- Squad timezone for the window; member timezone for weeks (already in stats) and the night-owl clock.
- Wrapped and the share image never carry another member's name, avatar or number outside the in-app race, nor
  anything about body, weight, food, calories or steps.
- Never log names, workout days, roasts or entries.
- Fixed dates: build by 27 Dec, deploy 28 Dec, opens itself 30 Dec 00:00 squad time.
- The opening date can be moved on the dev stage only (`WRAPPED_OPENS_ON`); production always uses the constant.

**Scale/Scope**: under 20 members, about 6 period weeks, ≤ 3 roasts, 6 roast rules, 1 share template.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status |
|---|---|
| I. Spec-driven | ✅ spec 038 with the owner's 6 defaults + 5 clarifications (share dots, card after one view, strip line, "off" sticks with a "Turn roasts on" link, dev open-date override + live check); nothing outside it |
| II. Type safety | ✅ new strict `WrappedResponseSchema` (roasts a discriminated union, no free text); `SquadPulseSchema.wrappedOpen` with a default; `NOT_OPEN` added to `ApiErrorCodeSchema` |
| III. Test-first domain | ✅ `domain/wrapped.ts` gets failing tests first (race, captions, roasts, window, period); lean rule: one handler test file for access rules only |
| IV. IaC / serverless | ✅ one route via `.also` on `squad-raids`; no new function, table, bucket or permission (the function already reads the table and avatars). The dev-only `WRAPPED_OPENS_ON` comes from `StageConfig` in CDK (no console change), and a stack test keeps it off prod |
| V. Server-authoritative, fair scoring | ✅ places, totals and lead changes are computed on the server with the shared function and shown as sent; the browser derives only replay frames from the same function and the server's numbers. Weeks are member-local dates. No scoring, so nothing rewards overeating. |
| VI. Visibility | ✅ no amendment: other members appear only to signed-in members, only while visible on the leaderboard, with name, avatar and weekly workout-day counts (already public in-app via profiles, streaks, league). A hidden caller is not in their own race. Roasts are the caller's own. The share image carries only the viewer's own figures; others are unnamed dots spaced by place (Q1). |
| VII. Simplicity | ✅ computed on read, no store, no scheduler; reuses the stats reads, `rankRows`, `musclesFor`, the share renderer and the finale's share flow; one flag on an existing response instead of a new route |

Post-design re-check (after Phase 1): all pass. The one design addition, a `.theme-dark` copy of the dark tokens, is a
CSS duplication with a sync comment, not a constitution deviation.

## Project Structure

### Documentation (this feature)

```text
specs/038-squadfit-wrapped/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R15
├── data-model.md        # items read, derived shapes, phone keys (no new items)
├── quickstart.md
├── contracts/api.md     # GET /squad/wrapped, pulse.wrappedOpen, share input
├── checklists/requirements.md
├── mockups/wrapped-flow-iphone.png
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
packages/shared/src/
├── domain/wrapped.ts               # new: WRAPPED_2026, isWrappedOpen, wrappedPeriod, buildRace, raceCaptions,
│                                   #      yourRace, raceLanes, shareDots, roastFacts, pickRoasts
├── domain/wrapped.test.ts          # new (test first)
├── contracts/wrapped.ts            # new: WrappedResponseSchema, WrappedRoastSchema, …
├── contracts/squad-pulse.ts        # + wrappedOpen
├── contracts/errors.ts             # + NOT_OPEN
└── index.ts                        # export the two new modules

services/api/src/handlers/
├── squad-wrapped-get.ts            # new: window/preview, runners, period, roasts
├── squad-raids.ts                  # + case "GET /squad/wrapped"
└── squad-pulse-get.ts              # + wrappedOpen
services/api/src/lib/deps.ts        # + optional wrappedOpensOn (from WRAPPED_OPENS_ON, validated)
services/api/test/squad-wrapped-get.test.ts   # new
services/api/test/squad-pulse.test.ts         # + one wrappedOpen case

infra/lib/config.ts                 # StageConfig.wrappedOpensOn (dev only)
infra/lib/api-stack.ts              # squadRaids.also(GET "/squad/wrapped"); dev: squadRaids.fn.addEnvironment("WRAPPED_OPENS_ON", …)
infra/test/stacks.test.ts           # + only dev's squad-raids has WRAPPED_OPENS_ON; prod config has none

apps/web/src/
├── app/wrapped/page.tsx            # new segment (outside (app)): session in <Suspense>, API call, notFound(), viewport
├── app/wrapped/error.tsx           # new: dark "Try again" + ✕ to /squad
├── app/wrapped/fonts.ts            # new: Plex Sans 700 → --font-plex-sans-display
├── app/globals.css                 # + .theme-dark (copy of the dark tokens, sync comment)
├── app/(app)/squad/page.tsx        # WrappedCard first while pulse.wrappedOpen
├── app/(app)/workouts/page.tsx     # pass username to SquadStrip
├── app/(app)/workouts/gym/page.tsx # pass username to SquadStrip
├── components/squad-strip.tsx      # Wrapped line; early return lets it through
├── components/wrapped/
│   ├── wrapped-story.tsx           # player: card list, tap zones, progress, keys, ✕
│   ├── cover-card.tsx
│   ├── race-card.tsx               # lanes, rings, crown, week chip, caption (aria-live), pause/scrubber/replay
│   ├── your-race-card.tsx          # place, gap, place-per-week chart (SVG), leaders, comeback; hidden / 0-day variants
│   ├── roast-cards.tsx             # opt-in, roast card, "nothing to roast"
│   ├── wrapped-share.tsx           # canvas preview, chips, Share to Stories / download, "Turn roasts on" link
│   └── wrapped-card.tsx            # /squad entry: full card or replay row
├── lib/wrapped-flags.ts            # seen + roast choice (useSyncExternalStore stores)
├── lib/share-render.ts             # + drawWrapped, exportWrapped; loadShareFonts loads the display face
└── lib/plain.ts                    # WRAPPED_COPY, caption/gap/roast formatters ("You" verb forms)

CLAUDE.md                           # + "SquadFit Wrapped (feature 038)" section
```

**Structure Decision**: the existing monorepo layout. The domain and contract live in `packages/shared` (consumed as
source by API and web). The handler is one file dispatched by the `squad-raids` function. The web feature is a new
top-level segment `app/wrapped/` (like `app/setup`) so the `(app)` chrome is absent, with its components grouped
under `components/wrapped/`.

## Build order (fits the delivery plan)

1. **Dec 19–20, domain first**: `wrapped.test.ts` → `domain/wrapped.ts`; `contracts/wrapped.ts`, `NOT_OPEN`,
   `pulse.wrappedOpen`.
2. **Dec 21–22, API**: handler + test, dispatch, route, pulse flag, the dev-only open-date override (config, env,
   deps, stack test); `pnpm check`, `pnpm synth`.
3. **Dec 23–26, web**: `.theme-dark`, `app/wrapped/*`, story player, race, your race, roasts, share (`drawWrapped`),
   copy in `plain.ts`.
4. **Dec 27**: `/squad` `WrappedCard`, strip line, CLAUDE.md, admin preview run-through ([quickstart.md](quickstart.md)).
5. **Dec 28–29**: deploy dev and prod (web and API together; the pulse field defaults to false either way). On iPhone
   and S25: the entry points on dev (open-date override), and the race, roasts and share with real data on prod via
   `?preview=1`; check copy against real numbers ([quickstart.md](quickstart.md), "Go-live check" (a)).
6. **Dec 30, just after 00:00 squad time**: the live check on prod as a member ("Go-live check" (b)).

## Complexity Tracking

None. No constitution deviation: one route multiplexed onto an existing function (the documented pattern), no new
store, library or service.
