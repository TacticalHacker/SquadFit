# Quickstart: validating SquadFit Wrapped 2026 (038)

## Prerequisites

- `pnpm install`, then `pnpm check`. This must pass, including `packages/shared/src/domain/wrapped.test.ts`,
  `services/api/test/squad-wrapped-get.test.ts` and the new cases in `squad-pulse.test.ts` and `infra/test/stacks.test.ts`.
- `pnpm synth`. The stack test asserts the Api stack is ≤ 500 resources (expected about 399: one route on `squad-raids`)
  and that only dev carries `WRAPPED_OPENS_ON`.
- For a deployed check: `pnpm deploy:dev`, one admin (`pnpm admin admins add <you>`, then sign in again) and at least 3
  other members with workouts since mid-November, one of them hidden from the leaderboard (Settings → Squad).
- Before 30 Dec, on prod everything manual goes through `/wrapped?preview=1` as the admin; the entry points are
  checked on dev with the open-date override (see "Go-live check").

## Automated checks

Domain (`wrapped.test.ts`), contracts in [contracts/api.md](contracts/api.md), shapes in [data-model.md](data-model.md):

| Case | Expect |
|---|---|
| First workouts 18 Nov (visible) and 9 Nov (hidden) | period starts Mon 16 Nov, ends Sun 27 Dec, 6 weeks |
| Squad date 29 Dec / 30 Dec / 31 Jan / 1 Feb | closed / open / open / closed |
| Weekly `[3,4,5,3,2,4]` vs `[4,4,4,4,4,4]` | running totals, places with ties sharing, crowns on every tied leader |
| Leader A in weeks 1–2, B alone from week 3 on | one lead change (week 3), caption "B takes the lead in week 3 and never gives it back" |
| Week 1 has a single leader | week 1 is never a lead change |
| Viewer 2nd, 3 behind | final caption "Swathi wins with 24 days. You finish 2nd, 3 behind."; gap "3 days behind Swathi" |
| Last in week 1 → tied 3rd of 5 | comeback shown (climb ≥ 2); climb of 1 → none |
| 10 runners, viewer 9th | lanes = top 7 + viewer labelled 9th; scale = true max |
| Runner totals changed, places unchanged | share dots unchanged (positions by place only) |
| 4 leg days vs 19 chest/back days; 6 vs 18; 4 vs 5 | fires; fires (exactly ⅓); doesn't (chest/back < 6) |
| No Sundays and no Tuesdays, Sat 6 / Mon 5, 5 weeks trained | `missing-weekday` picks Sunday |
| 17 unticked sets, 4 of them inside the edit window | counts 13 |
| Latest set 22:29 / 22:30 / 03:59 / 04:00 local | no / yes / yes / no |
| No rule fires | `roasts: []` (web: "We looked hard…") |

Handler (`squad-wrapped-get.test.ts`, in-memory fakes):

| Case | Expect |
|---|---|
| Clock on 29 Dec (squad tz), member | 404 `NOT_OPEN` |
| Same, admin with `preview=1` / member with `preview=1` | 200 with `preview: true` / 404 `NOT_OPEN` |
| Hidden caller with workouts | `you.hidden: true`, `you.place: null`, not in `race.runners`, `you.total` = their days |
| Hidden member with the earliest first workout | `period.start` unchanged |
| Response for another runner | only `userId, displayName, avatarUrl, isYou, weekly, place, total` |
| Clock on 18 Dec, `deps.wrappedOpensOn = "2026-12-18"`, member | `/squad/wrapped` 200 (`preview: false`); pulse `wrappedOpen: true` |
| Pulse on 29 Dec / 30 Dec, no override | `wrappedOpen` false / true |
| Stack: prod config, dev template | prod has no `wrappedOpensOn`; only dev's `squad-raids` function has `WRAPPED_OPENS_ON` |

## Manual end-to-end (dev, admin preview)

1. **Way in** (the card and strip line follow `pulse.wrappedOpen`, which ignores preview: on prod only from 30 Dec,
   on dev with the open-date override, see "Go-live check"): `/squad` shows "Your 2026 Wrapped is here" first, and Workouts' squad strip shows the same
   line. Open it, close with ✕ → back on `/squad`, where the card is now one line ("Replay your 2026 Wrapped") and the
   strip line is gone (SC-001, US4).
2. **Race**: the cover shows the real week count and dates. The race plays week by week (about 2.5 s a week), with dashed
   rings, week chip and caption; pause and drag the scrubber; the final week reads "Ghost race · Final" with the replay
   button. Totals match three members' profiles for the same weeks (SC-002).
3. **Your race**: place of N, total, gap line, place-per-week chart, leader per week, comeback when it applies.
4. **Roasts**: tap **Roast me** → up to 3 cards with "Based on: …". **Turn off roasts** → straight to Share. Reopen
   Wrapped → no opt-in card and no roast cards ("off" sticks); the share card has a small **Turn roasts on** link.
   Tap it → the roast cards show, then Share again with the "A roast" chip. Reopen → no opt-in, the roasts show.
5. **Share**: on iPhone Safari and the Galaxy S25 (Chrome), **Share to Stories** opens the share sheet with
   `squadfit-wrapped-2026.jpg` (1080 × 1920). Toggle the chips; the preview and image follow. Other runners are grey dots
   spaced evenly, with no names or numbers (SC-005). On desktop Firefox, it downloads.
6. **Hidden member**: sign in as the hidden member. The race shows everyone else; "Your race" is the hidden notice with
   their total; the share image has no place and no race line.
7. **Fit and motion**: every card fits 360 × 780 with Safari's toolbar showing (SC-003); with Reduce Motion on, the race
   steps through still frames. First card shows in under 2 s on a throttled 4G profile (SC-004).
8. **Logs**: CloudWatch `/calci/dev/api`, `filter @logStream like /squad-raids/`: no names, days or roast text.

## Go-live check (entry points)

`pulse.wrappedOpen` ignores preview, so on production the `/squad` card and the strip line (US4, P1) appear only at
00:00 on 30 Dec. The owner chose **both** checks:

**(a) 28 Dec, dev stage with the open-date override**
1. `pnpm deploy:dev`. Dev's `StageConfig.wrappedOpensOn` puts `WRAPPED_OPENS_ON` on the dev `squad-raids` function, so
   dev is open now. Prod is untouched.
2. Run the web against dev: a `.env.local` with the dev stage's `API_URL` and `COGNITO_CLIENT_ID` (dev has its own user
   pool, `calci-dev`), then `pnpm dev`. To reach it from the phones on the same Wi-Fi, start the dev server with the
   Mac's LAN address as its hostname (`next dev -H <LAN IP>`). Next 16 blocks other hostnames unless they are in
   `allowedDevOrigins`; keep that change local. Session cookies aren't `secure` in dev, so plain http works.
   An Amplify branch build with the dev env vars works too.
3. On the iPhone and the S25, as a dev member who hasn't opened Wrapped: opening the app on Workouts opens Wrapped by
   itself, once. Close with ✕ on the cover: you are back on Workouts, and it doesn't open again on reload. Then `/squad` shows the full Wrapped card first, and Workouts' folded strip
   shows "Your 2026 Wrapped is here" in place of its summary, with the gym list not moving. Open Wrapped, close with ✕:
   the card is now the one-line replay row and the strip line is gone. Run step 1 above end to end.
4. The race, roasts and share **with real data** are checked on prod the same day through `/wrapped?preview=1` as the
   admin (steps 2–7).

**(b) 30 Dec, just after 00:00 squad time, production**
- On a phone signed in as a member (not only the admin): `/squad` shows the Wrapped card first, the Workouts strip shows
  the line, and `/wrapped` opens without `?preview=1`. If anything is off, the fix is a normal deploy; the window is
  already open.
