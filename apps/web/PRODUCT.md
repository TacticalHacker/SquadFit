# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One friend group (the PRD expected about 3 people) who train and want to keep each other accountable. They know each other. Accounts are created by the operator or an admin; there is no public sign-up.

The main situation is a member in the gym, holding a phone in one hand, logging sets between lifts.

A public landing page and invite waitlist exist, but they are secondary: future design work serves the friend group, not newcomers or a wider market.

## Product Purpose

SquadFit is a social fitness and nutrition tracker. Members log gym sets, activities, food, steps and body weight, and see each other's training through a weekly league, squad raids, programs, a feed and reactions.

The job it must do best is **fast set logging at the gym**. When that pulls against squad features, the AI coach or the combined day view, fast logging wins.

## Positioning

**The squad is the USP.** A private tracker for one friend group, where the competition and accountability are worked out from what members already log.

Each member can also connect their own AI client (Claude, ChatGPT and others, over MCP) to their own data. This supports the product; it is not the main claim.

## Operating Context

- Gym logging on a phone, between sets, on the member's own local day.
- Food logging through the day, including photos that the member's AI agent can estimate.
- Steps synced from Apple Health through an AI client, an iPhone Shortcut or Health Auto Export.
- Weeks run Monday to Sunday; the league closes weekly in the squad's timezone.
- Admins manage the exercise library, member accounts, raids and programs in the app. An operator CLI handles the rest.

## Capabilities and Constraints

- Feature behaviour is defined in `specs/` (under the repo root) and summarised in the root `CLAUDE.md`. Product input is `docs/prd.md`; rules are in `.specify/memory/constitution.md`.
- The server decides "today", the edit window (today and the 2 previous days), totals, streaks and ranks. The client only displays them and previews optimistically.
- Privacy (constitution VI): sharing is per member and enforced on the server; members hidden from the leaderboard are never named; absolute body weight is never shown to others; nothing is ranked by calories, total weight lifted or body weight.
- The AI coach acts only as the member whose key it holds.

## Brand Commitments

- Name: SquadFit (working title in the PRD).
- **Phone, one-handed, first.** Almost every visit is from a phone at the gym, between sets. Design and check at 360 px wide (Galaxy S25) and 402 px (recent iPhones): big numbers, the main action within thumb reach, readable at arm's length. Desktop only has to work well.
- **The "Chalkboard" look is binding for the app (feature 045)**: charcoal and chalk (dark) or paper and graphite (light), electric lime for anything tappable, ember orange only for streaks and PRs, big condensed numbers. Public pages and Wrapped keep the "Training Log" look. Rules are in the root `CLAUDE.md` ("Theme") and `src/app/globals.css`.
- **Plain, no-shame wording.** Everyday words, numbers with units, no jargon such as "e1RM", and never "missed", "failed" or "broken" about a member's effort. Shared phrases live in `src/lib/plain.ts`.

## Evidence on Hand

- Real member logs inside the app. The only figures published to anonymous visitors are the lifter count and the 7-day workout count.
- The landing page preview mockups are static illustrative copy, not real data.
- There are no testimonials, customer stories, benchmarks or pricing. Do not invent any.

## Product Principles

1. Logging a set is the fastest thing in the product; nothing may add steps to it.
2. Members log once. Squad scores, streaks and progress come from those logs.
3. Compare effort and consistency, never calories, total weight or bodies.
4. Each member controls what the squad sees.
5. Say it plainly and never shame.

## Accessibility & Inclusion

No product-wide standard has been decided. Individual specs already commit to reduced-motion handling, screen reader announcements and labels, keyboard-operable tabs and sheets, and WCAG AA text contrast on the landing page.
