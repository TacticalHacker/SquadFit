# Implementation Plan: Clear weight entry — equipment & one-arm

**Branch**: `029-equipment-weight-entry` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

## Summary

Every strength set gains `equipment` and `oneArm`. One pure module (`domain/equipment.ts`) owns volume, variant keys,
library equipment metadata, duplicate-name matching and the past-log answer. Lift statistics are keyed per
exercise + equipment + arm. An operator command merges duplicates and assigns the obvious equipment; the member answers
the rest in the set sheet.

## Technical Context

TypeScript strict, pnpm monorepo (shared / api / web / infra), Next.js 16, Lambda + single-table DynamoDB, zod,
Vitest (lean rule). No new AWS resources: the API stack is at 496 of 500, so the answer reuses the existing
`…/confirm` route.

## Constitution Check

- I Spec-driven: this folder. II: all new fields in shared zod contracts. III: test-first for volume, per-variant PRs,
  duplicate matching, the answer rewrite and its authorization. IV: no new resources. V: volume, PRs and migration are
  server-side; league points never use kg. VI: others see equipment/arm only as part of sets they already see; no new
  figure, no amendment. VII: no preference item (last choice = latest session), no new route.
- Post-design re-check: pass.

## Project Structure

```text
packages/shared/src/domain/equipment.ts        new: types, volume, variants, formatting, duplicate match, past-log answer
packages/shared/src/domain/{gym,gym-drawer,pr,squad,boards,league,raid,program,share-card,member-profile,muscle-map,exercise-match}.ts
packages/shared/src/contracts/{gym,coach,squad-profile,share}.ts
services/api/src/lib/{gym-save,gym-view-loader,gym-repo,own-exercises,member-view,past-logs,equipment-migrate,squad-stats}.ts, lib/mcp/*
services/api/src/handlers/{gym-entry-confirm-put,squad-member-get}.ts
apps/web/src/components/{gym-drawer,gym-screen,custom-exercise-form,plates-sheet,day-card,member-profile,squad-feed}.tsx
infra/scripts/admin.ts                          `gym equipment-migrate [--apply]`
```
