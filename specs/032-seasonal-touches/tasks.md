---

description: "Task list for feature 032: Seasonal touches (December / New Year)"
---

# Tasks: Seasonal touches (December / New Year)

**Input**: Design documents from `/specs/032-seasonal-touches/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/ui.md](contracts/ui.md), [quickstart.md](quickstart.md)

**Tests**: Constitution III ("Lean tests") requires failing tests for new pure domain functions only. Here that is
`seasonFor` (T002). No component, copy, CSS or styling tests.

**Organization**: Tasks are grouped by user story so each can be built and checked on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 lights + logo mark, US2 greeting, US3 snowfall, US4 chrome fixes

## Path Conventions

Monorepo: `packages/shared/` (domain + tests), `apps/web/src/` (Next.js app). Paths below are from the repo root.

## Theme exception (applies to every seasonal task)

Gold only: every seasonal mark uses `bg-accent` / `text-accent` (never `accent-fill`, never red/green, no
gradients, glows, blur or scale). Emoji appear only in the greeting text. The tree icon, twinkle and
snowfall are the one-season exception agreed in the spec's Clarifications. Seasonal elements are
`aria-hidden` and `pointer-events-none` unless stated.

---

## Phase 1: Setup

**Purpose**: Confirm a clean baseline.

- [X] T001 On branch `032-seasonal-touches`, run `pnpm check` from the repo root and note any failures that already exist, so later failures can be told apart

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The season rule and the server-side "today" every story reads.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T002 [P] Write failing Vitest tests in `packages/shared/test/season.test.ts` for `seasonFor(date)` (import from `../src`), one `it` per date, exact expected objects: `"2026-11-30"` → `{ phase: null, greeting: null }`; `"2026-12-11"` → `{ phase: "christmas", greeting: { kind: "countdown", year: 2026, daysLeft: 20 } }`; `"2026-12-25"` → `{ phase: "christmas", greeting: { kind: "christmas" } }`; `"2026-12-27"` → `{ phase: "new_year", greeting: { kind: "countdown", year: 2026, daysLeft: 4 } }`; `"2026-12-31"` → `{ phase: "new_year", greeting: { kind: "year_end", year: 2026 } }`; `"2027-01-01"` → `{ phase: "new_year", greeting: { kind: "new_year", year: 2027 } }`; `"2027-01-02"` → `{ phase: null, greeting: null }`
- [X] T003 Implement `packages/shared/src/domain/season.ts` per [contracts/ui.md](contracts/ui.md): export types `SeasonPhase`, `SeasonGreeting`, `Season` and `seasonFor(date: string): Season`. Rules from [data-model.md](data-model.md): "12-01…12-26 → `christmas`; 12-27…12-31 and 01-01 → `new_year`; else `null`"; greeting `christmas` on 12-24 and 12-25, `year_end` on 12-31, `new_year` on 01-01 (year = that date's year), otherwise `countdown` with `daysLeft` = "days from the date to 31 Dec of that year (≥ 1)" via `daysBetween` from `./day`; `greeting` is `null` when `phase` is `null`. Read month/day from the string; never construct a local `Date`. T002 must pass
- [X] T004 Add `export * from "./domain/season";` to `packages/shared/src/index.ts` next to the `./domain/day` export
- [X] T005 In `apps/web/src/app/(app)/layout.tsx` `Shell`, after both session awaits, compute `const today = localDate(new Date(), profile.timezone)` and `const season = seasonFor(today)` (imports from `@calci/shared`), also take `username` from `requireProfile()`, and add `relative` to the `<header>` class. Render nothing new yet. If the dev overlay flags `new Date()` during prerender, add `await connection()` (from `next/server`) right before it (research R1)

**Checkpoint**: `pnpm --filter @calci/shared test -- season` passes; the app looks unchanged.

---

## Phase 3: User Story 1 - The app looks festive on every screen (Priority: P1) 🎯 MVP

**Goal**: Twinkling gold string lights on the header's bottom edge and a gold tree (1–26 Dec) or sparkle (27 Dec – 1 Jan) after the wordmark, on every signed-in page.

**Independent Test**: [quickstart.md](quickstart.md) §2. On 11 Dec any signed-in page shows the lights and the tree in light and dark mode; with reduced motion the dots are still; on 2 Jan the header matches `main`.

- [X] T006 [P] [US1] In `apps/web/src/app/globals.css`, after the `.training-ring` block, add `@keyframes sf-twinkle { 0%, 100% { opacity: 1 } 50% { opacity: 0.3 } }` and `.twinkle { animation: sf-twinkle 2.4s ease-in-out infinite; }` with a comment "Feature 032: header string lights (opacity only; still with reduced motion via the global rule)"
- [X] T007 [P] [US1] Create `apps/web/src/components/season-lights.tsx` (server component, no `"use client"`): `export function SeasonLights()` returns an `aria-hidden` `div` with `pointer-events-none absolute inset-x-0 bottom-0 translate-y-1/2`, containing an inner `mx-auto flex max-w-2xl justify-between px-4` with 28 `span`s of `size-1 rounded-full bg-accent`. Every odd-index dot gets `hidden sm:block` (fewer dots on phones). Every third dot gets `twinkle` plus an inline `style={{ animationDelay: \`${(i % 7) * 0.35}s\` }}` so the twinkle is staggered
- [X] T008 [US1] In `apps/web/src/app/(app)/layout.tsx`, when `season.phase` is set: make the wordmark link `inline-flex items-center gap-1` and append `<TreePine aria-hidden size={16} strokeWidth={1.75} className="text-accent" />` for `"christmas"` or `<Sparkle … />` (same props) for `"new_year"` (lucide-react); render `<SeasonLights />` as the last child of `<header>`. With `season.phase === null` the header markup is unchanged (FR-005)

**Checkpoint**: US1 is shippable on its own (MVP).

---

## Phase 4: User Story 2 - A personal greeting on Workouts (Priority: P1)

**Goal**: A dismissible greeting with emoji under the day nav on both Workouts tabs, today only.

**Independent Test**: [quickstart.md](quickstart.md) §3. Check the wording on 11, 25 and 31 Dec and 1 Jan; hide it and reload (stays hidden); a past day shows no greeting.

- [X] T009 [P] [US2] In `apps/web/src/lib/plain.ts`, add `export const SEASON_COPY = { hide: "Hide greeting" } as const;` and `export function seasonGreetingText(season: Season, displayName: string): string` (import type `Season` from `@calci/shared`; return `""` when `season.greeting` is null): countdown → `` `${season.phase === "new_year" ? "✨" : "🎄"} December · ${n} ${n === 1 ? "day" : "days"} left in ${year}` ``; christmas → `` `🎄 Merry Christmas, ${displayName}` ``; year_end → `` `✨ Last session of ${year}?` ``; new_year → `` `🎆 Happy New Year, ${displayName}. First session of ${year}.` ``
- [X] T010 [P] [US2] Create `apps/web/src/components/season-greeting.tsx` (`"use client"`), props `{ username: string; date: string; text: string }`. Storage key `sf:season:v1:<username>:<date>`, value `"1"`. Copy the guarded storage pattern from `apps/web/src/lib/draft-review.ts` (`browserStorage()` from `@/lib/gym-draft`, a custom change event plus `storage`, try/catch on read and write) inside this file. Read with `useSyncExternalStore(subscribe, () => hidden(username, date), () => true)` so the server render is hidden. When visible, render a `fade-in` row `flex items-start gap-2`: `<p className="min-w-0 flex-1 line-clamp-2 text-sm text-ink-2">{text}</p>` and a close `button` (`aria-label={SEASON_COPY.hide}`, lucide `X` size 16 stroke 1.75, `grid min-h-11 min-w-11 -my-3 -mr-3 place-items-center rounded-md text-muted active:bg-press`) that writes the key
- [X] T011 [US2] In `apps/web/src/app/(app)/workouts/gym/page.tsx` `GymContent`, compute `const season = seasonFor(view.today)` and render `<SeasonGreeting username={username} date={view.today} text={seasonGreetingText(season, profile.displayName)} />` directly after `<DayNav …/>` only when `view.date === view.today && season.greeting`
- [X] T012 [US2] Same in `apps/web/src/app/(app)/workouts/page.tsx` (Activities tab): change `const { profile } = await requireProfile()` to also take `username`, then render `SeasonGreeting` after `<DayNav …/>` under the same condition

**Checkpoint**: US2 works with or without US1.

---

## Phase 5: User Story 3 - Gold snowfall when the app opens (Priority: P2)

**Goal**: About 4 seconds of gold snowfall over the top of the screen on the first signed-in page view of each local day, per device.

**Independent Test**: [quickstart.md](quickstart.md) §4. Delete the `sf:snow:v1:` keys and reload: it plays once; taps work during it; a reload doesn't replay it; with reduced motion the flakes are still and fade.

- [X] T013 [US3] In `apps/web/src/app/globals.css` add `@keyframes sf-snow { from { transform: translate(0, -10%); opacity: var(--flake-o, 0.8) } 66% { opacity: var(--flake-o, 0.8) } to { transform: translate(var(--flake-dx, 12px), 45vh); opacity: 0 } }` and `@keyframes sf-fade-out { from { opacity: var(--flake-o, 0.8) } to { opacity: 0 } }`. **After** the existing reduced-motion block (so it wins), add `@media (prefers-reduced-motion: reduce) { .snow-still { animation: sf-fade-out 1.5s ease-out forwards !important; transform: none !important; } }`, with a comment that fades are allowed under reduced motion (FR-008)
- [X] T014 [US3] Create `apps/web/src/components/season-snow.tsx` (`"use client"`), props `{ username: string; date: string }`, key `sf:snow:v1:<username>:<date>`. First render returns `null`. In a mount effect: if storage says `"1"`, do nothing; else write `"1"` first (guarded try/catch, blocked storage just plays), set `playing` true, and set a 4200 ms timeout that sets it false (cleared on unmount). While playing, render an `aria-hidden` `div` `pointer-events-none fixed inset-x-0 top-0 z-40 h-[45vh] overflow-hidden` with 20 flakes from a fixed, deterministic list (no `Math.random` during render): 16 `span`s `absolute top-0 rounded-full bg-accent snow-still` sized 3–6 px, plus 4 lucide `Snowflake` (size 12, strokeWidth 1.75, `absolute top-0 text-accent snow-still`). Each flake gets inline `left` (%), `animation: sf-snow <2.4–3.2>s linear <0–1.2>s both`, `--flake-o` (0.5–0.9) and `--flake-dx` (−16 to 16 px). If ESLint flags `setState` in the effect, derive the start with `useSyncExternalStore` plus a ref instead (research R4)
- [X] T015 [US3] In `apps/web/src/app/(app)/layout.tsx` `Shell`, render `{season.phase ? <SeasonSnow username={username} date={today} /> : null}` right after `</header>`

**Checkpoint**: US3 works on top of Phase 2 alone.

---

## Phase 6: User Story 4 - The app chrome looks finished (Priority: P3)

**Goal**: Audit fixes A1, A3, A4, A6.

**Independent Test**: [quickstart.md](quickstart.md) §5. Phone browser bar matches the page in both modes; header and bottom bar match in background and press colour; a slow reload shows a header-shaped placeholder with no jump.

- [X] T016 [P] [US4] In `apps/web/src/components/form-bits.tsx`, add and export `chromeButtonClass` = `` `grid min-h-11 min-w-11 place-items-center rounded-md text-muted ${motion} hover:text-ink active:bg-press active:duration-0` `` with a comment "Borderless header icon links (bell, settings); same press colour as the bottom tabs (feature 032, audit A3)"
- [X] T017 [P] [US4] In `apps/web/src/components/nav-links.tsx` `BottomNav`, change `bg-surface` to `bg-paper` (audit A1)
- [X] T018 [P] [US4] In `apps/web/src/app/layout.tsx` `viewport`, add `themeColor: [{ media: "(prefers-color-scheme: light)", color: "#faf7f2" }, { media: "(prefers-color-scheme: dark)", color: "#141310" }]` with a comment "keep equal to --bg in globals.css (audit A4)"
- [X] T019 [US4] In `apps/web/src/app/(app)/layout.tsx`: use `chromeButtonClass` for `NotificationsLink` (keep `relative`) and `SettingsLink` in place of their inline class strings; replace the Suspense fallback with a local `ShellSkeleton` that renders the same `<header>` box (wordmark link, `<nav aria-label="Main" className="hidden sm:block"><NavLinks /></nav>`, right-side slots: two empty `min-h-11 min-w-11` boxes and a `size-8 rounded-full bg-surface-1` avatar block, for both the phone and `sm` variants), the same content wrapper `div` with `aria-busy="true"`, and `<BottomNav />`. No seasonal elements in the skeleton (audit A6)

**Checkpoint**: All four stories are done.

---

## Phase 7: Polish & Cross-Cutting

- [X] T020 Add a "## Seasonal touches (feature 032)" section to `CLAUDE.md` after the feature 027 section: `seasonFor` in `domain/season.ts` (phases, greeting kinds, server-side from the profile timezone / `view.today`); `SeasonLights`, `SeasonSnow` (`sf:snow:v1:`), `SeasonGreeting` (`sf:season:v1:`); wording in `plain.ts` (`SEASON_COPY`, `seasonGreetingText`); the one-season theme exception (emoji in the greeting, tree mark, twinkle, snowfall; gold `--accent` only); signed-in app only. In the Theme section, note `chromeButtonClass`, the shared `bg-paper` chrome and `themeColor`
- [X] T021 Run `pnpm check` from the repo root; fix any typecheck, lint or test failures this feature introduced
- [X] T022 Walk through [quickstart.md](quickstart.md) §2–§5 in `pnpm dev` (light and dark mode, 320 px width, reduced motion, Slow 4G) and fix what doesn't match the spec's acceptance scenarios

---

## Dependencies & Execution Order

- **Phase 1 → Phase 2** (T002 → T003 → T004; T005 after T004).
- **After Phase 2**, US1–US4 are independent of each other:
  - US1: T006, T007 in parallel → T008
  - US2: T009, T010 in parallel → T011, T012
  - US3: T013 → T014 → T015
  - US4: T016, T017, T018 in parallel → T019
- **Shared files** (edit one at a time): `(app)/layout.tsx` is touched by T005, T008, T015, T019; `globals.css` by T006 and T013.
- **Polish** after the stories you ship.

## Parallel Examples

```text
# Phase 2
T002 season.test.ts   (alone first; then T003)

# US1
T006 globals.css twinkle  |  T007 season-lights.tsx

# US2
T009 plain.ts copy        |  T010 season-greeting.tsx

# US4
T016 form-bits.tsx  |  T017 nav-links.tsx  |  T018 app/layout.tsx
```

## Implementation Strategy

1. **MVP**: Phase 1–2, then US1 (lights + mark). It is visible on every page and already gives the season.
2. **Add US2** (greeting) next, the other P1 and the most personal touch.
3. **Add US3** (snowfall), then **US4** (chrome fixes). US4 can also ship first or alone; it doesn't depend on the season.
4. Finish with Phase 7. Ship before mid-December so the Christmas phase gets most of its run.
