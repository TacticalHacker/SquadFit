# Tasks: 041 class workouts

## Foundation (shared, test-first)
- [x] T001 Tests: `classes.test.ts` (class rate worked example, hard > easy, intensity minutes, parser: words, hours, own names, new class, past and locked days)
- [x] T002 `domain/classes.ts`; `classType` on `CustomWorkoutInputSchema`; `DayView`/`DayRow`/`DayEntry` fields and `setClass` change in `day-view.ts`; contracts

## US1/US2 Classes, intensity and focus (P1)
- [x] T003 Test: entry PUT re-rates a class from body weight and returns intensity minutes; rejects intensity on a non-class
- [x] T004 `workout-repo.ts` (`updateEntryClass`, class type on create/edit, read new attributes), fakes
- [x] T005 `entry-put.ts`, `custom-workouts.ts` (class default calories), `day-view-loader.ts` (week entries)
- [x] T006 Web: class chips, `ClassFields` on logged classes, summary line, Class type in the activity form, wording in `plain.ts`

## US3 Voice (P1)
- [x] T007 `lib/speech.ts`, `voice-log-sheet.tsx` (lazy), `logSpokenActivity` action, read-back toggle

## US4 Intensity minutes (P2)
- [x] T008 Line + tip on Activities from `DayView.intensityWeek`

## Finish
- [x] T009 CLAUDE.md section; `pnpm check`, `pnpm synth`, web build
