# Feature Specification: Chalkboard look

**Feature Branch**: `045-chalkboard-look`

**Created**: 2026-12-28

**Status**: Draft

**Input**: Roshan loved the "gym chalkboard" phone mockups (Today, Set logger, Squad, You; dark and light) and asked
to take them into the real app: "Start PRs 1 to 6", and "Make sure all the features that it has still is displayed
on the new UI".

## Clarifications

### Session 2026-12-28

- Q: How is the work split? → A: Small PRs, one branch each, stacked: (1) this spec, (2) colours and number font,
  (3) set logger, (4) PR buzz and chalk burst, (5) a colour per squad friend, (6) Workouts list. The Squad page
  (7) and the tab bar (8) come later.
- Q: Wrapped (feature 038) opens on 30 Dec. → A: Nothing here touches Wrapped: `/wrapped`, `components/wrapped/`,
  the `.theme-dark` block, `share-render.ts` and `app/wrapped/fonts.ts` stay as they are. The Wrapped card on Squad
  and the Wrapped line in the Workouts squad strip keep their code. None of these PRs is merged before Wrapped's
  Dec 30 deploy, because deploys run from `main`. Update Dec 29: Roshan asked for Wrapped to follow the new theme too,
  so T011 restyles it (colours, fonts and corners only; same cards, rules and data).
- Q: Logged sets were green; lime is now the tap colour. → A (default, Roshan didn't pick): logged sets are **chalk**
  (white on dark, graphite on light), so lime only ever means "tap this".
- Q: Tabs? → A: Roshan, Dec 28: "Add You tab". Part 8 makes them **Workouts, Food, Squad, You**; You opens your own
  profile (streak, PRs, history) and covers Settings. Food keeps its tab.
- Q: The PR moment breaks "no scale animations". → A (default): allowed for this one moment only: a short chalk
  burst on the PR set, none at all with reduced motion.
- Q: Mockup parts the app doesn't have? → A: Not built (see "Out of scope"). Every feature the touched screens
  have today stays on screen.

## User Scenarios & Testing

### User Story 1 - The app reads like a chalkboard (Priority: P1)

In dark mode the app is charcoal with chalk-white text; anything tappable is electric lime; streaks and PRs are
ember orange. In light mode it is paper and graphite with the same lime and a deeper ember. Big numbers (weights,
reps, streak, totals) use a bold condensed face so they read at arm's length.

**Acceptance Scenarios**:

1. **Given** any page under the app shell (Workouts, Food, Squad, Settings, Notifications, profiles), **Then** it
   uses the chalk colours, light or dark from the phone setting as before.
2. **Given** `/wrapped`, the landing page, sign-in or setup, **Then** they look exactly as before.
3. **Given** the primary button of a section, **Then** it is solid lime with dark text.

### User Story 2 - Log a set one-handed (Priority: P1)

The set logger keeps every behaviour from features 006, 025, 029, 031, 033, 034, 036 and 037 (focus, Log set N of
M, tick box, chips −2.5 / +2.5 / +5 / +10, "Last" line, rest timer, ••• menu, equipment chips, Finish exercise,
drafts and offline) and gets the chalk look: weight and reps in the condensed face, bigger steppers, logged sets as
chalk lines, the lime Log button under the thumb.

**Acceptance Scenarios**:

1. **Given** a set in focus, **Then** the footer shows the lime **Log set N of M** button, 56 px or taller.
2. **Given** a logged set, **Then** its line and box are chalk (not green), and tapping it still brings it back.
3. At 360 px wide, "102.5" kg and "reps per arm" fit with no overflow.

### User Story 3 - Feel a PR (Priority: P2)

When a set would be a PR, the badge and ★ are ember and the phone buzzes, as before (feature 019: the buzz fires
inside the tap that makes the PR, usually a stepper tap). When the member logs that set, a short chalk burst plays
on its box.

**Acceptance Scenarios**:

1. **Given** a PR set is logged, **Then** a burst of chalk marks plays once on that set's box, under 700 ms, and the
   buzz and the announcement work as in feature 019.
2. **Given** reduced motion is on, **Then** no burst plays; the buzz and the badge still show.

### User Story 4 - Know who's who at a glance (Priority: P2)

Each squad friend has their own colour, the same everywhere they appear (avatar ring, raid bar segment, squad
strip). It is worked out on the phone from the members the page already has (sorted by id, six colours), so nothing
new is stored or sent. Part 5 colours the open Workouts squad strip; part 7 colours the Squad page (who trained today, league bars, raid barbell).

**Acceptance Scenarios**:

1. **Given** the same member on Squad and on Workouts, **Then** they have the same colour.
2. **Given** a member hidden from the leaderboard, **Then** they are never given a colour of their own (they stay in
   the unnamed "Others" share, constitution VI).

### User Story 5 - Workouts list in the new look (Priority: P2)

The Workouts gym tab keeps its order and features (DayNav and streak pill, DayStrip, squad strip, Gym | Activities,
today's minutes and kcal, Repeat, Share, muscle map, search, muscle tabs with Today, logged-first list, AI adjusted
chips, "N not ticked", Not sent, draft review line, Custom Exercise, PulseBar) with the chalk look: the streak in
ember with the number in the condensed face, logged exercises with chalk ticks.

## Requirements

- **FR-001**: Logging a set still takes one tap (Product Principle 1). No change to saving, drafts, PRs, totals,
  points, privacy or any API. No new data is stored.
- **FR-002**: Colours only through tokens in `globals.css`. The chalk tokens apply when the app shell is on the page
  (`:root:has(.theme-chalk)`), so `/wrapped` and the public pages keep the Training Log tokens.
- **FR-003**: New tokens `--ember`, `--ember-soft`, `--ember-fill`, `--on-ember-fill` (streaks and PRs only) and member colours `--member-1..6`.
  Lime (`--accent-fill`) marks only what is tappable or selected. `--success` is chalk.
- **FR-004**: Barlow Condensed (600, 700, 800) is loaded only by the app shell; body text stays IBM Plex Sans.
- **FR-005**: Tap targets at least 44 px; text at least 4.5:1 against its background in both modes.
- **FR-006**: Share images keep their current look (they draw from fixed colours in `share-render.ts`, which Wrapped
  also uses).
- **FR-007**: Every feature on a touched screen stays reachable (Roshan's ask). A PR that moves one says where.

- **FR-008** (Roshan, Dec 28: "Site looks nothing like the mockUI"): each screen follows the mockup's layout, not
  only its colours: card shapes, spacing and order. Each layout PR lists what it kept from the real app that the
  mockup doesn't show, and what it dropped and why.

### Set logger: kept from the app, not in the mockup

- Equipment chips and the one-arm chip (feature 029), the unit in the weight card's label ("kg total").
- A tick box on the set in focus (log it in place, untick a logged set opened to fix it), Add set, ••• (rest timer,
  removes) and ✕, the rest timer pill, the save status, drafts, "Unusual jump" and the past-logs question.
- Plate chips −2.5 / +2.5 / +5 / +10 that set the weight (the mockup's ± 1.25 / 2.5 / 5 picked the step size).
- Sets still to do as tiles in the grid (the mockup lists logged sets only), so any set can be opened.
- "Finish exercise" when all sets are logged (the mockup's "Next: <exercise>" needs a workout plan, which doesn't exist).

### Workouts: kept from the app, not in the mockup

- The previous and next day arrows and "Back to today" (the mockup only shows today), the Gym | Activities tabs, Repeat,
  Share, the squad strip, the muscle map, search, the muscle tabs and the full exercise list (the mockup has no way to
  add an exercise), the draft review line and the coach card.
- The heading is "Today", "Yesterday" or the weekday (the mockup's "Push day" needs workout plans).
- The card lists what was logged or drafted today (the mockup's "Today's plan" with planned sets needs plans).
- Tiles show time, sets and calories burned. The mockup's protein and steps tiles belong to Food and Health sync,
  and the day's own gym figures fit this screen.
- The Today muscle tab is gone: the card shows the same exercises.

### Squad: kept from the app, not in the mockup

- "Past weeks" stands where the mockup has "December": the league is weekly points, and there's no month view
  (constitution VI). The Volume column shows points.
- The squad goal is the live raid (the mockup's goal counts workouts, which the app doesn't have). It's hidden when no
  raid is live. The full raid card, Program, who trained today, the weight card and the Title race follow the feed.
- Movement since yesterday, title chips, the crown, Your week, the rival line, the breakdown sheet, "Not started"
  and reactions on every feed item stay.
- The per-row points bars are gone (the goal bar is the one bar in the mockup).

### You: kept from the app, not in the mockup

- The You tab is your own profile, so friends' profiles get the same layout with their name as the heading.
- Weight lifted this week, club badges, crowns and titles, raids and programs cleared, the sharing settings link, the
  12-week heatmap, the steps chart, your weight card and the activity timeline follow the three cards.
- The rings show this week's workout days and, when you share steps, average steps. Protein isn't on profiles (it
  belongs to Food and to nutrition sharing), so there is no protein ring.
- "Your squad colour" isn't shown: the profile page doesn't load the squad roster.
- The Wrapped "Remind me" card is left out: there's no reminder feature, and Wrapped stays as it is.

### Food: no mockup screen

- Food follows the mockups' card style (big condensed numbers, tiles, one lime button, one card per meal). Every part
  of the page stays: fasting card, targets prompt, pending photo note, the add sheets, entry editing, macro rings,
  My foods and the fasting link.

## Out of scope (in the mockups, not in the app)

- Leaderboard volume (kg) column and a month view: constitution VI forbids per-member kg outside a raid, and the
  league is weekly points.
- A squad goal counted in workouts, a squad name, a named day ("Push day") with a planned set count: none exist.
- A Wrapped "Remind me" on a You page: no such feature, and it would touch Wrapped.
- A theme toggle: the app follows the phone setting.
- A Today tab that merges Workouts and Food: Food keeps its own tab (part 8 adds You instead).

## Success Criteria

- **SC-001**: At 360 px and 402 px wide, in light and dark mode, the logger and the Workouts list show no overflow.
- **SC-002**: `/wrapped` renders exactly as on `main` before this feature.
- **SC-003**: `pnpm check` passes on every PR.
