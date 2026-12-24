# Implementation Plan: Class workouts & voice log

**Branch**: `041-class-workouts` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

## Summary

Own activities gain an optional `classType`; activity entries gain optional `intensity` and `focus`. One pure module
(`domain/classes.ts`) owns the MET table, the class rate, intensity minutes and the spoken-sentence parser. The class
rate is stored as the entry's normal rate snapshot (60 min : MET × kg), so every existing calorie path keeps working.
The web adds class chips, an intensity/focus panel on logged classes, an intensity-minutes line and a "Say it" sheet
built on the browser's Web Speech API.

## Technical Context

TypeScript strict, pnpm monorepo, Next.js 16, Lambda + single-table DynamoDB, zod, Vitest (lean rule). **No new
route, function or AWS resource** (the Api stack budget is unchanged): the fields ride on `PUT /workouts/entries/…`,
`POST|PUT /workouts/custom` and `GET /workouts`. No new dependency: speech uses `SpeechRecognition` /
`webkitSpeechRecognition` and `speechSynthesis`.

## Constitution Check

- I Spec-driven: this folder. II: new fields in shared zod contracts (`EntryPutSchema`, `WorkoutRowSchema`,
  `DayViewSchema`, `CustomWorkoutInputSchema`), parsed at both ends. III: test-first for `classRate`/`classCalories`,
  `intensityMinutes`, `parseClassUtterance`, and the entry handler's class rule (happy path + non-class rejection).
  IV: no new resources. V: calories, the edit window and intensity minutes are computed on the server; the parser only
  fills a preview. VI: class type, intensity, focus and intensity minutes are own-only (no squad, feed, MCP or public
  change), so no amendment. VII: no preference item, no new route, no library.
- Post-design re-check: pass.

## Project Structure

```text
packages/shared/src/domain/classes.ts        new: class types, MET table, classRate/classCalories, intensityMinutes, parser
packages/shared/src/domain/{day-view,workouts}.ts, contracts/workouts.ts
services/api/src/handlers/entry-put.ts       class rate on tick and on intensity/focus changes
services/api/src/lib/{workout-repo,custom-workouts,day-view-loader}.ts
apps/web/src/components/{workout-checklist,custom-workout-form}.tsx, new class-fields.tsx, voice-log-sheet.tsx
apps/web/src/lib/{plain,speech,voice-readback-pref}.ts, server/actions/workouts.ts
```

## Complexity Tracking

| Choice | Simpler option rejected |
|---|---|
| `loadDayView` reads the week's entries (one range query instead of the day query) for intensity minutes | A new summary route (no route budget) or computing in the browser from 7 requests |
