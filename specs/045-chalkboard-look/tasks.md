# Tasks: Chalkboard look (045)

Each part is its own PR, stacked on the one before. None is merged before Wrapped's Dec 30 deploy.

- [x] T001 PR 1, this spec.
- [x] T002 PR 2, colours and number font: chalk tokens (light and dark) under `:root:has(.theme-chalk)` in
  `globals.css`; `--ember`, `--ember-soft`; `--success` chalk; larger radii; Barlow Condensed in the `(app)` layout
  (`font-display`); `theme-chalk` on the app shell; `themeColor` for the app shell. Docs: root `CLAUDE.md` Theme,
  `apps/web/PRODUCT.md`.
- [x] T003 PR 3, set logger: condensed weight and reps, bigger steppers, chalk logged lines, lime Log button.
- [x] T004 PR 4, PR moment: ember PR badge, `ChalkBurst` on the logged PR set (`prefers-reduced-motion`: none).
- [x] T005 PR 5, member colours: `memberColor(userId)` (`apps/web/src/lib/member-color.ts`), avatar ring, raid bar and squad
  strip; hidden members stay "Others".
- [x] T006 PR 6, Workouts list: ember streak pill, condensed totals, chalk ticks on logged rows.
- [ ] T007 Check on a phone at 360 and 402 px, light and dark (Roshan, on `pnpm dev`).
- [x] T008a PR 7, Squad page: friend colours (`RosterColorsProvider`), condensed headings, ranks and points, ember leader. The Wrapped card stays first and unchanged.
- [x] T008b PR 8, tabs: Workouts, Food, Squad, You (`/you` opens your own profile; its own PR).
- [x] T009 Fix the three phone bugs (jammed ••• and ✕, double avatars on the squad strip, page stuck after nested sheets): PR 49.
- [x] T010 Match the mockup layouts, one PR per screen, each with a preview rendered from the app's own code:
  - [x] T010a Set logger: header, Last time / Best tiles, weight and reps cards, set tiles, 76 px Log button, PR hint and banner.
  - [x] T010b Workouts: date heading, streak pill, day tiles, Today card, resume button, stat tiles.
  - [x] T010c Squad: heading, week switch, squad goal bar, leaderboard rows, feed cards.
  - [x] T010d You: heading, streak card, week rings, PR list.
  - [x] T010e Food: calories-left card, tiles, Add food button, one card per meal.
- [x] T011 Wrapped in the chalkboard look (Roshan, Dec 29: the Wrapped pages don't follow the new theme): `.theme-chalk-dark` (charcoal and lime, always dark) replaces `.theme-dark`, Barlow Condensed for headings and big numbers (`app/wrapped/fonts.ts`), 24 px cards, ember crown for the week's leader, and the share image in the same colours (`CHALK` in `share-render.ts`). Every card, rule and privacy limit is unchanged.
