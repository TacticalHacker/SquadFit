# Tasks: 029 equipment & one-arm

## Foundation (shared, test-first)
- [x] T001 Tests: `equipment.test.ts` (volume factors, duplicate match, past-log answer incl. halving)
- [x] T002 `domain/equipment.ts`
- [x] T003 Library: merges, `bicep-curl`, Bent-Over Row, `buildLibrary`, search aliases, weight step (`gym.ts`, `muscle-map.ts`)

## US1/US2 Set sheet (P1)
- [x] T004 Contracts (`gym.ts`, `coach.ts`) and `gym-drawer.ts` chips/arm
- [x] T005 `gym-save.ts`, views, own-exercise defaults
- [x] T006 Web: drawer chips, headers, suffix, toggle, Plates, tips; list; search preset; custom form; wording

## US3 PRs, volume, squad (P1)
- [x] T007 Test: per-variant PRs and baseline (`squad`)
- [x] T008 `squad.ts`, `pr.ts`, `boards.ts`, `league.ts`, `raid.ts`, week volumes
- [x] T009 Day cards, profile PR board, share card + their contracts and web

## US4 Past logs (P2)
- [x] T010 Tests: answer route authorization; migration dry run / combine
- [x] T011 Repo rewrite, answer via confirm route, question card in the drawer
- [x] T012 `lib/equipment-migrate.ts` + `pnpm admin gym equipment-migrate`

- [x] T012b Catalog duplicates: move days, retire the row; hide rows shadowed by a built-in in the admin list
- [x] T012c Rewrites keep `updatedAt`, `jumpConfirmedAt`, `doneAt`; one lift-key helper for every reader; PR event ids per variant; drafts keep equipment; aliases in name matching

## US5 MCP (P2)
- [x] T013 `upsert_workout_log`, history, descriptions

## Finish
- [x] T014 CLAUDE.md section; `pnpm check`, `pnpm synth`
