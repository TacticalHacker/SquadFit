# Feature 046: more Wrapped cards

Roshan, Dec 29: "Start them now", "all these must land tomorrow only in the wrapped", and for the logbook "how many
workouts user logged.. maybe something more creative with this.. go wild". Six cards join the Wrapped
2026 story (feature 038) for the Dec 30 launch, built only from data SquadFit already stores, inside `/wrapped` only.

## Cards, in story order

1. **Cover** (unchanged).
2. **Together** (new): the squad's workout days in the period (runners only), the busiest week and the busiest month,
   and the biggest raid of the period with the squad's counted total and whether it was cleared.
3. **Ghost race** (unchanged).
4. **Closest rivalry** (new): the two neighbours in the final standings with the smallest gap (then the most swaps,
   then nearest the top), how many days apart they finished and how many times the lead between them changed.
5. **Squad roles** (new): every runner gets one role, so nobody is just "last". Roles go out in a fixed order, each to
   the best runner who has none yet (ties: finishing order): The Anchor (longest streak in workout days), The Climber
   (biggest rise in estimated max on one built-in lift, as a percent), The Improver (sessions that beat the last one),
   PR Hunter (PR days), The Workhorse (workout days), Front Runner (weeks leading the race), The Comeback (places
   climbed from week 1). Anyone left is The Regular, with their workout days.
6. **Logbook** (new): every exercise and activity each runner logged in the period, drawn as a wall of chalk tiles
   (one tile per entry, or per few entries when the squad has logged a lot), with each runner's most-logged built-in
   exercise as their "signature" and the squad's most-logged exercise. Listed in finishing order with no rank numbers
   or labels about who logged least, so a member with one entry reads as "1 logged", never as a joke.
7. **Your race** (unchanged).
8. **Your chapter** (new, the caller only): PR days, sessions that beat the last one, the heaviest ticked set, and a
   front/back muscle map of the period.
9. **Roasts**, **Share** (unchanged; the share image is unchanged).
10. **Next raid** (new, last): the raid live now or the next scheduled one; admins see "Plan a January raid" when
   there is none.

## Privacy (constitution VI, unchanged)

- Squad cards cover runners only (members visible on the leaderboard); hidden members are never named or counted in
  roles or the rivalry.
- Nobody's kg, volume, calories or body weight is shown to anyone else. The Climber is a percent on a built-in lift
  (never a member's own exercise name). The logbook shows counts of logged exercises and built-in exercise names only. The raid total is the squad's counted total, which the raid card already shows.
- The chapter is the caller's own and never reaches the share image or any other member.
- Not built, because they would break these rules or need data the app doesn't have: combined tonnage, volume share,
  a squad poster image, calorie targets, nudges ("Enforcer"), a squad streak ("Clutch Saver"), relay days.

## API

`GET /squad/wrapped` gains optional `squad`, `rivalry`, `roles`, `logbook`, `chapter`, `nextRaid` and `canPlanRaid`
(`WrappedResponseSchema`), computed on read like the rest of Wrapped. The logbook reads each runner's entries for the
period (one query per runner; the caller's are reused). Optional, so web and API can deploy in either
order. Nothing is stored and nothing needs a backfill.
