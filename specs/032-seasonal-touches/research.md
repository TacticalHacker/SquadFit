# Research: Seasonal touches (feature 032)

The spec has no open questions (three clarifications, 2026-12-11). These decisions cover how to build the
festive version inside the existing app and theme.

## R1. One pure season rule, fed from the server

- **Decision**: `seasonFor(date: string): Season` in `packages/shared/src/domain/season.ts` returns the
  phase (`"christmas"` 1–26 Dec, `"new_year"` 27 Dec – 1 Jan, `null` otherwise) and the greeting kind:
  `christmas` (24–25 Dec), `year_end` (31 Dec), `new_year` (1 Jan, year = that date's year) or
  `countdown` (any other season day, `daysLeft` = days from the date to 31 Dec, `year`). Wording is not
  in the domain (it lives in `plain.ts`, R5).
- **Inputs**: the header (`Shell`) uses `localDate(new Date(), profile.timezone)`; the Workouts pages use
  `view.today` from the API (same profile timezone), so the greeting and the day nav never disagree.
- **Cache Components**: `new Date()` fails a prerender, but `Shell` runs at request time inside
  `<Suspense>` and reads cookies in `requireProfile()` first; the call goes after that await. If the dev
  overlay still flags it, add `await connection()` just before (Next docs,
  `migrating-to-cache-components.md`, "Fix synchronous IO").
- **Rationale**: constitution V (never UTC, server decides) and III (day-boundary math is pure and tested).
- **Alternatives considered**: browser clock (device zone, not the profile's; hydration mismatch); a
  `season` field on `GET /me` (contract change and deploy for data the web server already has).

## R2. Logo mark

- **Decision**: lucide `TreePine` (Christmas phase) or `Sparkle` (New Year phase), 16 px,
  `strokeWidth={1.75}`, `text-accent`, `aria-hidden`, inside the wordmark link after the text
  (`inline-flex items-center gap-1`). Static.
- **Rationale**: both exist in the installed lucide-react 1.73; outline icons in the text-safe gold pass
  3:1 in both modes and keep the unread badge as the header's only solid gold.

## R3. String lights

- **Decision**: `SeasonLights` (server-renderable, no state): an `aria-hidden` absolutely positioned row
  on the header's bottom edge (`header` becomes `relative`), inside the same `max-w-2xl px-4` box so it
  lines up with the content. About 28 dots of 4 px, `rounded-full bg-accent`, evenly spaced
  (`flex justify-between`). Every third dot gets `.twinkle` with a staggered `animation-delay` (opacity
  1 → 0.3 → 1 over ~2.4 s, `ease-in-out`, infinite). Fewer dots below `sm` (every other dot hidden) so
  phones are not crowded. `pointer-events-none`.
- **Colour**: `bg-accent`, not `bg-accent-fill`: turmeric fill on light paper is ≈1.8:1 and fails SC-005;
  the text-safe amber (light) / turmeric (dark) passes 3:1 in both modes.
- **Reduced motion**: the existing global rule sets animation duration to 0, which leaves the dots at
  full opacity, still. No extra code.
- **Alternatives considered**: a `radial-gradient` dotted border (the theme bans gradients, and it can't
  twinkle per dot); an SVG string with bulbs (more drawing for the same effect).

## R4. Snowfall

- **Decision**: `SeasonSnow` client component rendered once by `Shell` when the phase is on, with
  `username` and the server-computed local `date`. On mount (effect), if `sf:snow:v1:<username>:<date>` is
  not `"1"`, write it and play; otherwise render nothing. Playing = a `fixed inset-x-0 top-0 h-[45vh]
  pointer-events-none z-40 overflow-hidden` layer with ~20 flakes: mostly 3–6 px `bg-accent` dots plus 4
  lucide `Snowflake` glyphs at 12 px, each with its own left position, delay (0–1.2 s), duration
  (2.4–3.2 s) and opacity. Keyframes `sf-snow`: translateY from −10 % to the layer height with a small
  sideways drift, opacity fading to 0 over the last third. The layer unmounts after 4.2 s.
- **Reduced motion**: the global rule would end the animation instantly (invisible). Inside the
  reduced-motion media query, `.snow-still` (class on each flake) re-enables a 1.5 s **opacity-only**
  keyframe (`sf-fade-out`) with higher specificity than `*`, so flakes show still and fade (FR-008).
- **Taps**: `pointer-events-none` on the layer and flakes, so nothing under it is blocked (SC-004).
- **Why an effect**: the server never knows whether the device saw it, so the first render shows
  nothing (no hydration mismatch) and the effect decides once. The flag is written *before* playing so a
  fast reload doesn't replay. If the lint rule against `setState` in effects fires, the start can instead
  be derived with `useSyncExternalStore` (`hydrated` + flag read once into a ref) like `gym-screen.tsx`.
- **Alternatives considered**: canvas particles (more code, no gain at 20 flakes); playing on every page
  load (spec says once per day); storing on the server (a write for a 4-second effect).

## R5. Greeting

- **Decision**: `SeasonGreeting` client component under `DayNav` on both Workouts tabs, only when
  `view.date === view.today` and `seasonFor(view.today).greeting` is set. The page builds the text on the
  server with `seasonGreetingText(season, profile.displayName)` from `lib/plain.ts` and passes
  `{ username, date, text }`. Muted `text-sm`, at most 2 lines (`line-clamp-2`), a close button (lucide
  `X`, `aria-label` = `SEASON_COPY.hide`), `.fade-in`. Dismissal at `sf:season:v1:<username>:<date>`,
  read with `useSyncExternalStore` (server snapshot = hidden), guarded like `lib/draft-review.ts`.
- **Wording** (`SEASON_COPY` in `plain.ts`): countdown `"{🎄|✨} December · {n} day(s) left in {year}"`,
  christmas `"🎄 Merry Christmas, {name}"`, year_end `"✨ Last session of {year}?"`, new_year
  `"🎆 Happy New Year, {name}. First session of {year}."`. Emoji are text, so they don't count as icons;
  the exception is recorded in the spec.
- **Contrast**: `text-ink-2` (not `text-muted`) so the line passes 4.5:1 in both modes (SC-005).
- **Activities page**: it reads only `profile` today; it will also take `username` from `requireProfile()`.

## R6. Browser theme colour (audit A4)

- **Decision**: `viewport.themeColor` in `app/layout.tsx`: light `#faf7f2`, dark `#141310` (media
  entries), with a comment to keep them equal to `--bg` in `globals.css`.
- **Rationale**: Next's `Viewport.themeColor` accepts media-scoped colours (`generate-viewport.md`); the
  meta tag cannot read CSS variables.

## R7. One chrome surface and press colour (audit A1, A3)

- **Decision**: `BottomNav` `bg-surface` → `bg-paper`. New `chromeButtonClass` in `form-bits.tsx`
  (`grid min-h-11 min-w-11 place-items-center rounded-md text-muted hover:text-ink active:bg-press
  active:duration-0` + the shared motion string) for the bell and Settings links. Bottom tabs already
  press to `bg-press`.
- **Alternatives considered**: raising the header to `bg-surface` (a heavier band in light mode).

## R8. Loading placeholder (audit A6)

- **Decision**: `ShellSkeleton` as the `(app)/layout.tsx` Suspense fallback: the same header box
  (wordmark link, `NavLinks` on wider screens, three empty 44 px slots, a 32 px round `bg-surface-1`
  avatar block), the content wrapper and `BottomNav`. No seasonal elements (they need the timezone); the
  mark sits after the wordmark and the lights are absolutely positioned, so neither moves anything when
  they appear.

## R9. Tests (constitution III, lean)

- **Decision**: `packages/shared/test/season.test.ts`: 30 Nov (off), 11 Dec (christmas, countdown 20,
  2026), 25 Dec (christmas greeting), 27 Dec (new_year phase, countdown 4), 31 Dec (year_end 2026),
  1 Jan 2027 (new_year 2027), 2 Jan (off). No component, copy or styling tests.
