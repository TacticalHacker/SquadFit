# Implementation Plan: More fasting plans (040)

**Branch**: `040-fasting-plans` | **Spec**: [spec.md](spec.md)

## Summary

Add `13:11` and `daily` to `FASTING_PLANS`. A `PlanRatio` type (`"<fast>:<eat>"`) replaces `FastingPlan` in the timeline functions (`planHours`, `walkFasts`, `windowCloseAt`, `windowOpensFor`, `windowHitDates`, `fastedToday`), so existing callers and tests keep passing literal plans. `fastingRatio(settings)` turns "daily" into `"<h>:<24-h>"`; `hitDayOf(plan)` picks the day rule, passed as an optional `by` argument (default `"end"`).

## Constitution Check

- I: this folder. II: `DailyFastHoursSchema` in the shared contracts. III: domain tests first in `packages/shared/test/fasting.test.ts`, handler tests in `services/api/test/fasting.test.ts`. IV: no infra change. V: day rule computed on the server in the member's timezone. VI: no new exposure. VII: no new routes or items.

## Changes

| File | Change |
|---|---|
| `packages/shared/src/domain/fasting.ts` | plans, `PlanRatio`, `DailyFastHoursSchema`, `fastingRatio`, `hitDayOf`, `dailyHours` in settings (default 16), `by` on hit functions, view uses the ratio |
| `packages/shared/src/contracts/me.ts` | optional `dailyHours` on `FastingSettingsInputSchema` |
| `services/api/src/lib/profile-repo.ts` | `fastingDailyHours` read/write (only when sent); plan read via `FastingPlanSchema` |
| `services/api/src/lib/fasting.ts` | squad marker uses ratio + day rule |
| `apps/web/src/components/fasting-settings-form.tsx` | 5-way plan control, Daily hours stepper |
| `apps/web/src/components/fasting-card.tsx`, `lib/plain.ts`, `server/actions/fasting.ts` | labels, copy, `dailyHours` in the action |

## Complexity Tracking

None.
