# Research: SquadFit Wrapped 2026 (feature 038)

All decisions checked against `main` at 98dc0d4 (spec commit) on 2026-12-18.

## R1. Where the race numbers come from

**Decision**: A runner's week value is `SQUADSTATS.weeks[<Monday>].days`. The stats are read with one
`deps.squad.batchGetStats(ids)` over the community, the same read `GET /squad/pulse` and the league already do.

**Rationale**: `buildMemberStats` (`domain/squad.ts`) already buckets distinct workout days (`isWorkoutEntry`) by
`weekStart(date)` of the member's own local date, from all entries, on every write. Both conditions are already met:
the definition matches FR-011 and the weeks are member-local (Edge Cases: other timezones). No entries of other
members are read.

**Alternatives considered**: reading every member's entries for the period (N range queries, more data, the same
answer); using league `facts` (only weeks since feature 026 went live, and points-shaped).

## R2. Who runs, and the period start

**Decision**: Runners = profiles from `listCommunity()` with `leaderboardVisible !== false` and ≥ 1 workout day in the
period. The period start = `weekStart` of the earliest `firstWorkoutDate` among those same visible members, clamped to
no earlier than `2025-12-29` (the Monday of the week holding 1 Jan 2026). The end is the constant `2026-12-27`. When no
visible member has a first workout, the start is the caller's own first workout week; when the caller has none
either, the period is empty (race `null`, total 0).

**Rationale**: FR-001 and FR-010. Pulse's `visibleTo` is deliberately **not** reused: it returns true for the caller
even when they are hidden, which would put a hidden caller in their own race and let their date move everyone's
week 1. The clamp only guards against bad data (the edit window stops back-dating, and history starts in Nov 2026).

**Alternatives considered**: all members' first dates (leaks a hidden member's start date into everyone's week 1);
a fixed 16 Nov start (wrong if the operator logged earlier; the spec says "from the squad's first workout week").

## R3. Window check and admin preview

**Decision**: `isWrappedOpen(squadToday)` is `"2026-12-30" <= squadToday <= "2027-01-31"`, where
`squadToday = localDate(now, squadSettings.timezone)`. `GET /squad/wrapped` returns 404 `NOT_OPEN` outside it unless
`preview=1` **and** `caller.isAdmin`. A non-admin sending `preview=1` gets the same 404 (no hint that preview exists).
`NOT_OPEN` is added to `ApiErrorCodeSchema`.

**Dev-only open-date override** (owner decision, after plan):
- The signature is `isWrappedOpen(squadToday, opensOn = WRAPPED_2026.opensOn)`. The close date is never overridden.
- `StageConfig` (`infra/lib/config.ts`) gains `wrappedOpensOn?: string`, set for **dev only** (e.g. `"2026-12-18"`).
  `api-stack.ts` adds it to the `squad-raids` function as `WRAPPED_OPENS_ON` with `fn.addEnvironment` (the
  `USER_POOL_ID` pattern), which adds no resource.
- `getDeps()` reads it once into an optional `Deps.wrappedOpensOn`. Anything that isn't a real `YYYY-MM-DD`
  (`DateSchema`) is ignored. Test fakes leave it unset.
- Both `squad-wrapped-get` and `squad-pulse-get` pass `deps.wrappedOpensOn` to `isWrappedOpen`, so on dev the
  `/wrapped` page, the `/squad` card and the strip line all open together.
- Prod config has no value, and a stack test asserts it, so production opens only on 30 Dec.

**Rationale**: Whole days in the squad timezone, so a plain date comparison is exact (00:00 on the 30th to 23:59 on
the 31st) and opens by itself (SC-001). Same admin claim as feature 015 (`Caller.isAdmin`). The override exists because
`pulse.wrappedOpen` ignores preview: without it, the P1 entry points could first be seen working at midnight on
30 Dec, too late to fix them calmly. The owner also keeps a live check on prod just after midnight.

**Alternatives considered**: instants via `zonedInstant` (needless for whole days); `requireAdmin`'s 403 for a
non-admin preview (would reveal the preview flag); the live check alone (finds a broken entry point too late); letting
admin preview turn on `wrappedOpen` in prod (admins would see member-facing UI early, and preview would leak into a flag
every member reads); a clock override on dev (Lambda has none, and it would skew every date rule).

## R4. How the web knows Wrapped is open (the `/squad` card and the strip line)

**Decision**: `SquadPulseSchema` gains `wrappedOpen: z.boolean().default(false)`, set by `GET /squad/pulse` from
`isWrappedOpen(localDate(now, settings.timezone))`. The handler already reads `getSquadSettings`. `/squad` and both
Workouts pages already fetch the pulse, and the strip polls it every 60 s. `/wrapped` itself relies on the API's 404
(`notFound()` in the page).

**Rationale**: The web never receives the squad timezone (`SQUAD_DEFAULT_TIMEZONE` may have been changed by
`pnpm admin squad timezone`), so it can't run the date check itself. This adds no route and no request. If the pulse
fails, the strip is already hidden and the `/squad` card is hidden too; `/wrapped` still works by URL. This is an
accepted edge (spec FR-005 asks only that nothing replaces a failed strip).

**Alternatives considered**: a field on `GET /me` (adds a settings read to every page); hard-coding Asia/Kolkata on
the web (wrong after a squad timezone change); a separate `GET /squad/wrapped/status` (+1 route, +1 request).

## R5. Race rules (pure, `packages/shared/src/domain/wrapped.ts`)

**Decision**:
- `buildRace(runners: { userId, name, weekly: number[] }[], viewerId)` → per week: running `totals`, competition
  `places` (via `rankRows`, ties ordered by name for display), `leaders` (all at the max total; none while the max is 0),
  `leadChange` (week index ≥ 1, leader set differs from the previous week's and has exactly one member); plus the final
  `place`/`total` per runner and `leadChanges` (count).
- `raceCaptions(race, viewerId)` → one structured caption per week in FR-015's priority, e.g.
  `{ kind: "leadChange", who: [id], week: 4, neverBack: true }`. Ids, not names: `plain.ts` turns ids into display
  names, and the viewer's id into "You" with the right verb form.
- `yourRace(race, viewerId)` → place, of, total, gap (`{ kind: "behind", ids (≤ 2), days, others } | { kind: "wonBy", days } | { kind: "tiedWin" }`),
  place per week, leaders per week, `comeback` (largest climb from week 1 place to final place, ≥ 2 places; ties → better
  final place → name).
- `raceLanes(race, viewerId, max = 8)` → the top 8, or the top 7 plus the viewer (with their place), scale max = the
  true largest final total.
- `shareDots(race, viewerId)` → positions 0–1 spaced evenly by **final place** (last place at 0, 1st at 1, tied
  runners share one spot), flagging the viewer. Totals never enter it (FR-041, Q1).

**Rationale**: FR-012–FR-016 are counting and tie rules that can silently go wrong, so they are constitution III domain
logic. They are shared, so the server's `place`/`total`/`leadChanges` and the browser's replay come from the same
function (constitution V: the server's numbers are the ones shown; the browser derives only the in-between frames).
Captions as data keep all wording in `plain.ts` (CLAUDE.md: squad wording lives there).

**Alternatives considered**: the server sends finished caption strings (wording would leave `plain.ts`, and "You"
differs per viewer anyway); computing everything in the browser (breaks constitution V for places).

## R6. Roast rules and their payload

**Decision**: `roastFacts(input)` + `pickRoasts(facts)` in `domain/wrapped.ts`. Input: the caller's entries for the
period (`workouts.listEntriesInRange(sub, start, end)`, one paged query), the caller's timezone, the caller's local
today, and the period weeks. Shared definitions:
- **counted set** = `completed && reps >= 1` on a strength gym entry (the muscle map's rule, feature 025);
- **workout day** = `isWorkoutEntry`;
- **leg day** / **chest-back day** = a day with a counted set whose `musclesFor(exerciseId, muscleGroup).primary`
  includes quads/hamstrings/glutes/calves, or chest/lats/upper-back;
- **night owl** = the latest `doneAt` of a counted set, converted to the caller's current timezone (`Intl`, `h23`) and
  measured on a day starting at 04:00 (`(minutes − 240 + 1440) % 1440`), fires when it is ≥ 18:30 on that scale
  (22:30–03:59 local);
- **unticked** = sets with `completed: false` on dates `< today − EDIT_WINDOW_DAYS`;
- **one-love** grouped by `exerciseId` (all equipment variants together), name = the entry's snapshot `name` of the
  latest entry;
- **missing-weekday**: weekday from the local date; several empty weekdays pick Sunday, Saturday, then Monday→Friday;
- **ghost-week**: the earliest 0-day week with a workout week before and after it.

Payload: a strict discriminated union on `id` with typed figures (see contracts/api.md), at most 3, in the spec's
priority. The draft's free-form `{ id, stat, figures }` becomes `{ id, ...typed figures }`; the big number and lines are
built in `plain.ts` from the figures.

**Rationale**: FR-020–FR-023. Typed figures make SC-005 checkable by schema: no roast field can carry body, food or
another member's data. Roasts read only the caller's own partition.

**Alternatives considered**: `stat: string` (unchecked text crossing the API); reading `SQUADSTATS` for weekday counts
(stats don't keep per-day lists).

## R7. `/wrapped` route: full screen, dark, its own error boundary

**Decision**: `apps/web/src/app/wrapped/` as its own segment (like `app/setup`), **not** under `(app)`:
- `page.tsx` reads the session inside `<Suspense>` (`requireProfile`), calls `GET /squad/wrapped[?preview=1]`, and maps
  404 `NOT_OPEN` to `notFound()`. It exports `viewport = { themeColor: "#141310" }` so Safari's toolbar is dark
  (Next 16 `viewport` export from a page, `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/generate-viewport.md`).
- `error.tsx` gives the "Try again" screen (the `(app)` boundary doesn't cover this segment), styled dark, with ✕ back to
  `/squad`.
- The proxy already gates every path outside `PUBLIC_PATHS`, so `/wrapped` is members-only with no proxy change.
- `LeagueBadgesProvider` lives only in `(app)/layout.tsx`; outside it the context default is `NO_LEAGUE_BADGES` (no
  throw). Wrapped avatars are rendered **without** `userId`, so no league crown or title shows. The only crown on the
  race is the race leader's (FR-013/FR-031), drawn by the race card itself.

**Rationale**: FR-032 (no app header or bottom tab bar): `(app)/layout.tsx` always renders both.

**Alternatives considered**: a fixed overlay inside `(app)` (the header and Suspense shell still load and flash;
`BottomNav` stays in the tab order); a `(story)` route group with a layout (one page doesn't need a group).

## R8. Forced dark tokens

**Decision**: Add a `.theme-dark` rule to `globals.css` right after the dark media query that re-declares the dark
custom properties plus `color-scheme: dark`, with a comment to keep it in sync with the media-query block (the same
rule `share-render.ts` follows for its `DARK` copy). The Wrapped root is `theme-dark fixed inset-0 bg-paper text-ink`.

**Rationale**: FR-032. Dark tokens exist only inside `@media (prefers-color-scheme: dark) { :root { … } }`, and plain CSS
can't reuse a block across a media query and a class, so it has to be a second copy of the values.

**Alternatives considered**: rewriting all tokens with `light-dark()` (touches the whole theme for one page); hard-coded
hex in Wrapped components (breaks the "colours only as CSS variables" rule).

## R9. Display weight 700 and fonts

**Decision**: A Wrapped-only `IBM_Plex_Sans({ weight: "700", subsets: ["latin"], variable: "--font-plex-sans-display" })`
declared in `app/wrapped/fonts.ts` and applied on the Wrapped root. Big numbers use `font-[family-name:var(--font-plex-sans-display)] font-bold`.
`loadShareFonts` gains an optional `root` element argument. It reads `--font-plex-sans-display` with
`getComputedStyle(root)` (the variable is set on the Wrapped root, **not** on `body`, so reading `body` would return
empty), and runs `document.fonts.load("700 40px <that hashed family>")` before `drawWrapped`. The share card passes its
Wrapped root element; existing callers pass nothing and keep their behaviour.

**Rationale**: Plex Sans stops at 700, and only 400/500/600 are loaded today. Adding 700 to the root declaration would
add a font file to every page's preload. A segment-local declaration loads only on `/wrapped` (SC-004 stays about
Wrapped, the rest of the app is unchanged). Loading it before drawing avoids a synthesized bold on the share image.

**Alternatives considered**: 700 in `app/layout.tsx` (preloads on every page); synthesized bold from 600 (uneven,
differs between canvas and DOM).

## R10. "Opened" flag (FR-004/FR-005) and roast choice (FR-024)

**Decision**: Both live in `localStorage`, keyed per member, read with `useSyncExternalStore` (the app's pattern for
`sf:squadstrip:v1`, `sf:musclemap:v1`, raid stamps):
- `sf:wrapped:seen:v1:<username>` = `1`, written when the story player mounts, except in an admin preview
  (`preview: true`), so an admin who previewed before 30 Dec still sees the full card on launch day;
- `sf:wrapped:roast:v1:<username>` = `on` | `off`. Roast me saves `on`; Skip and Turn off roasts save `off`. The opt-in
  card shows only while the key is unset, so "off" sticks and is never asked again (owner decision). The way back is
  the **Turn roasts on** link on the share card (spec FR-024, R12).

`WrappedCard` on `/squad` is a client component. Its **server snapshot is the one-line "Replay" row**, so after
hydration only an unseen member's card grows into the full card. That is a single shift at the top of the page, before
they interact, and it is accepted. Members who have watched see no shift on later visits, which covers most of the
33 days.

The strip must not move the gym list on the gym floor. While Wrapped is open and unseen, the Wrapped line **replaces
the folded strip's 44 px summary text** (same row, same height), and the faces and chevron stay. The strip's server
snapshot is "unseen", so for a member who has watched, hydration only swaps that row's text back to the normal summary:
no height change. The one remaining shift is rare and accepted. If the strip would otherwise render nothing (no other
members, raid, program or prompt), it is server-rendered for the Wrapped line and disappears after hydration for a
member who has watched. `username` is passed from the server pages (`requireProfile()` already returns it).

**Rationale**: The spec and the owner's draft keep both choices on the phone and nothing on the server. This is
the same mechanism the app already uses.

**Alternatives considered**: a non-httpOnly cookie read by the server (no shift at all, but a new mechanism next to the
auth cookies, for a one-time grow); server snapshot = full card (every later visit would shrink it after load, for a
month).

## R11. Race animation

**Decision**: React state holds the week index. Each lane's avatar is positioned with
`transform: translateX(calc(<fraction> * (100cqw - <avatar size>)))` inside a track with `container-type: inline-size`,
with `transition: transform 1200ms` and a `setTimeout` chain (1.2 s move + 1.3 s hold per week). The dashed ring is a
second absolutely-positioned element at last week's fraction. Pause, scrubber (`<input type="range">`, 44 px hit area)
and replay control the index. `prefers-reduced-motion` → `motion-reduce:transition-none`, so each week is a still
frame at the same cadence. The caption sits in an `aria-live="polite"` region, and an sr-only list gives the final
standings in text.

**Rationale**: FR-034 (no new library, smooth on mid-range phones). Transforms are composite-only. Container query units
work on iOS 16+ and Chrome on the S25.

**Alternatives considered**: a `requestAnimationFrame` loop (more code, same result); animating `left` (layout every
frame).

## R12. Story player

**Decision**: One client component `WrappedStory` with a card list built from the response + roast choice:
- Cover → Race (≥ 2 runners) → Your race | Hidden | Starts-with-first-workout.
- Then the opt-in (only while the choice is unset), or the roasts (only while it is on).
- Then Share (not for 0-day members).

The list is re-derived when the choice changes:
- **Roast me** → roasts are inserted and the player moves to Roast 1.
- **Skip** / **Turn off roasts** → the roast cards drop out and the player moves to Share.
- **Turn roasts on** (a small text link on Share, shown while the choice isn't on and the member has trained) → the
  choice becomes on, the roast cards (or "nothing to roast") are inserted before Share, and the player moves to the
  first of them.

Navigation:
- Tap zones are two transparent buttons (left 1/3 back, right 2/3 next) **under** each card's own controls. Card
  controls stop propagation, so FR-030 holds.
- ←/→ and Escape. ✕ is a `<Link href="/squad">`.
- Progress segments show done/current. No auto-advance.

**Rationale**: FR-024, FR-030, FR-033. All sequencing lives in one place, so "Share this roast" can jump to the share
card with a roast preselected, and turning roasts on or off never leaves the progress segments out of step.

## R13. Share image (`drawWrapped`)

**Decision**: `drawWrapped(ctx, input)` in `lib/share-render.ts` on the existing `DARK` palette and safe areas.
`input` = `{ place, of, totalDays, weeks, leadChanges, dots: { x, isYou }[], roast: { big, unit, line } | null, show: { place, days, roast }, fonts }`.
Exported as `squadfit-wrapped-2026.jpg` (JPEG q0.9). The share/download flow is the program finale's
(`program-finale.tsx`): `navigator.canShare({ files })` → `navigator.share`, `AbortError` = no message, otherwise download.
Hidden or fewer-than-2-runner viewers: no place and no race line (only days and the optional roast).

**Rationale**: FR-040/FR-041, with Q1 (dots by place) and the clarify default for fewer than 2 runners.

## R14. Api stack budget

**Decision**: `squadRaids.also(HttpMethod.GET, "/squad/wrapped")` in `infra/lib/api-stack.ts`. That's +1 resource (the
route); the integration and the function's table/avatar permissions are already there (`write: true, avatars: "read"`).
On dev only, the same function also gets the `WRAPPED_OPENS_ON` environment variable (R3). An environment change adds
no resource.

**Rationale**: CLAUDE.md budget (398 of 500); the existing stack test (`≤ 500`) covers it.

## R15. Tests (constitution III, lean rule)

**Decision**:
- `packages/shared/src/domain/wrapped.test.ts`: period start and clamp; `isWrappedOpen` at both edges and with an
  earlier `opensOn` (close date unchanged); race totals,
  ties/crowns, lead changes (week 1 never); caption priority (one case per rule incl. "never gives it back" and the
  shared lead); gap line; comeback (≥ 2 and tie-break); lanes top 8 / top 7 + you; share dots by place (totals don't move
  them); each roast's fire and no-fire boundary (leg-day ⅓, weekday pick order, unticked edit-window edge, one-love 60%/8,
  night-owl 22:29/22:30/03:59/04:00, ghost-week); "nothing to roast".
- `services/api/test/squad-wrapped-get.test.ts`: 404 `NOT_OPEN` outside the window; `preview=1` works for an admin and is
  refused for a member; a hidden caller gets `you.hidden: true` and is not among `race.runners`, and a hidden member's
  earlier first date doesn't move `period.start`; roasts are the caller's own; with `deps.wrappedOpensOn` set and the
  clock on 18 Dec, a member gets 200.
- `services/api/test/squad-pulse.test.ts` (existing file, one case): `wrappedOpen` is false on 29 Dec, true on 30 Dec,
  and true on 18 Dec with `deps.wrappedOpensOn`.
- `infra/test/stacks.test.ts` (one case): prod's `StageConfig` has no `wrappedOpensOn`, and in the dev template only the
  `squad-raids` function has `WRAPPED_OPENS_ON`. Budget check unchanged (≤ 500).
- No UI or copy tests.
