# Tasks: feature 046

- [x] T001 Pure rules, test-first, in `packages/shared/src/domain/wrapped-extras.ts`: `MemberYear`, `SquadRoles`,
  `ClosestRivalry`, `SquadTogether`, `WrappedRaids`, `YourChapter`, `SquadLogbook` (tests in `wrapped-extras.test.ts`).
- [x] T002 Contract: optional `squad`, `rivalry`, `roles`, `logbook`, `chapter`, `nextRaid`, `canPlanRaid` on
  `WrappedResponseSchema`.
- [x] T003 API: `WrappedExtrasBuilder` (`services/api/src/lib/wrapped-extras.ts`) in `GET /squad/wrapped`; the
  handler test checks that the squad cards name runners only and the chapter is the caller's.
- [x] T004 Web: Together, Closest rivalry, Squad roles, Logbook, Your chapter and Next raid cards in the story, wording in
  `plain.ts`, chalkboard look.
- [x] T005 Screenshots of every card with made-up members in `specs/046-wrapped-extras/screens/`.
