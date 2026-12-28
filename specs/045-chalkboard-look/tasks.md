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
