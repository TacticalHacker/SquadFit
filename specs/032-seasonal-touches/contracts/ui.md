# UI contracts: Seasonal touches (feature 032)

No HTTP, zod or MCP contract changes. These interfaces are internal to `@calci/shared` and the web app.

## `@calci/shared`: `domain/season.ts` (exported from `src/index.ts`)

```ts
export type SeasonPhase = "christmas" | "new_year";
export type SeasonGreeting =
  | { kind: "christmas" }
  | { kind: "year_end"; year: number }
  | { kind: "new_year"; year: number }
  | { kind: "countdown"; year: number; daysLeft: number };
export type Season = { phase: SeasonPhase | null; greeting: SeasonGreeting | null };
export function seasonFor(date: string): Season; // member-local YYYY-MM-DD
```

## Header: `app/(app)/layout.tsx`

- `Shell`: after the session read, `today = localDate(new Date(), profile.timezone)`, `season = seasonFor(today)`.
- `<header className="relative ...">`; when `season.phase`:
  - wordmark link: `SquadFit` + `<TreePine/>` (christmas) or `<Sparkle/>` (new_year), `aria-hidden`, 16 px, stroke 1.75, `text-accent`;
  - `<SeasonLights />` on the header's bottom edge;
  - `<SnowToggle />` before the bell (both header layouts);
  - `<SeasonSnow />` once, after the header.
- Bell and Settings links use `chromeButtonClass`.
- Suspense fallback = `ShellSkeleton` (header box, `NavLinks`, empty slots, content wrapper, `BottomNav`; no seasonal elements).

## Components

| Component | File | Kind | Props | Notes |
|---|---|---|---|---|
| `SeasonLights` | `components/season-lights.tsx` | server | none | ~28 × 4 px `bg-accent` dots, every 3rd `.twinkle` with staggered delay; every other dot hidden below `sm`; `aria-hidden`, `pointer-events-none` |
| `SeasonSnow` | `components/season-snow.tsx` | client | `{}` | 20 flakes falling continuously behind the content (`fixed -z-10`, `pointer-events-none`, `aria-hidden`); renders nothing on the server or when switched off (`sf:snow:v1`) |
| `SnowToggle` | `components/season-snow.tsx` | client | `{}` | header icon button, `aria-pressed`, label `SEASON_COPY.snow`, accent icon when on |
| `SeasonGreeting` | `components/season-greeting.tsx` | client | `{ username: string; date: string; text: string }` | under `DayNav`, today only; `text-sm text-ink-2 line-clamp-2`; close button (`X`, label `SEASON_COPY.hide`); hidden on server render and after dismissal (`sf:season:v1:…`); `.fade-in` |

## Workouts pages (`workouts/gym/page.tsx`, `workouts/page.tsx`)

```tsx
const s = seasonFor(view.today);
{view.date === view.today && s.greeting ? (
  <SeasonGreeting username={username} date={view.today} text={seasonGreetingText(s, profile.displayName)} />
) : null}
```

Placed directly after `<DayNav>`. The Activities page also takes `username` from `requireProfile()`.

## `BottomNav` (`components/nav-links.tsx`)

- Background `bg-paper` (was `bg-surface`).

## `form-bits.tsx`

- `chromeButtonClass`: borderless 44 px icon link, `text-muted`, `hover:text-ink`, `active:bg-press`.

## Wording (`lib/plain.ts`)

```ts
export const SEASON_COPY = { hide: "Hide greeting", snow: "Snowfall" } as const;
export function seasonGreetingText(season: Season, displayName: string): string;
// countdown: "🎄 December · 20 days left in 2026" (✨ in the new_year phase; "1 day left")
// christmas: "🎄 Merry Christmas, {name}"
// year_end:  "✨ Last session of 2026?"
// new_year:  "🎆 Happy New Year, {name}. First session of 2027."
```

## CSS (`app/globals.css`)

- `@keyframes sf-twinkle` (opacity 1 → 0.3 → 1) + `.twinkle { animation: sf-twinkle 2.4s ease-in-out infinite }`.
- `@keyframes sf-snow` (fall the full screen height with one sideways sway; infinite).
- Inside `@media (prefers-reduced-motion: reduce)`: `.snow-flake` is still, placed at `--flake-y`.

## Root viewport (`app/layout.tsx`)

```ts
themeColor: [
  { media: "(prefers-color-scheme: light)", color: "#faf7f2" }, // = --bg light
  { media: "(prefers-color-scheme: dark)", color: "#141310" },  // = --bg dark
],
```
