# Tasks: Chalkboard look (045)

Each part is its own PR, stacked on the one before. None is merged before Wrapped's Dec 30 deploy.

- [ ] T001 PR 1, this spec.
- [ ] T002 PR 2, colours and number font: chalk tokens (light and dark) under `:root:has(.theme-chalk)` in
  `globals.css`; `--ember`, `--ember-soft`; `--success` chalk; larger radii; Barlow Condensed in the `(app)` layout
  (`font-display`); `theme-chalk` on the app shell; `themeColor` for the app shell. Docs: root `CLAUDE.md` Theme,
  `apps/web/PRODUCT.md`.
- [ ] T003 PR 3, set logger: condensed weight and reps, bigger steppers, chalk logged lines, lime Log button.
- [ ] T004 PR 4, PR moment: ember PR badge, `ChalkBurst` on the logged PR set (`prefers-reduced-motion`: none).
- [ ] T005 PR 5, member colours: `memberColor(userId)` (`apps/web/src/lib/member-color.ts`), avatar ring, raid bar and squad
  strip; hidden members stay "Others".
- [ ] T006 PR 6, Workouts list: ember streak pill, condensed totals, chalk ticks on logged rows.
- [ ] T007 Check on a phone at 360 and 402 px, light and dark (Roshan, on `pnpm dev`).
- [ ] T008 Later: Squad page (part 7) and tabs (part 8), after Wrapped.
