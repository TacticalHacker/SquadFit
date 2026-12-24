# Feature 042: Public streak link for a phone widget

**Asked by**: Roshan, 24 Dec 2026 ("a squadfit widget which just shows my streak … one open API exposed"); he chose the open API over reading the MCP from a widget.

## What

A member can turn on a link that anyone holding it can read without signing in, so a home-screen widget can show their streak.

- `GET /public/streak/{shareId}` → `200 { "streak": 9, "lastWorkoutDate": "2026-12-23" }`.
- `streak` = the member's current streak in workout days, the same figure as the Workouts pill and `get_full_context` (`streakFigures(...).currentDays`, feature 024). `lastWorkoutDate` = `SQUADSTATS.lastWorkoutDate` (null with no workout yet).
- Nothing else: no name, avatar, user id, target, timezone, squad or lab data. Strict schema (`PublicStreakSchema`).
- Unknown, malformed or turned-off ids: the same `404 NOT_FOUND`.

## Owner controls (MCP only, like feature 039)

- `share_streak`: turn on, or make a new link (the old one stops working). Shows the URL once.
- `get_streak_share`: on/off, created, last used. Never the link.
- `stop_streak_share`: turn off.

## Data

- `STREAKSHARE#<sha256(id)>` / `STREAKSHARE` → `{ userId, createdAt }` (lookup).
- `USER#<sub>` / `STREAKSHARE` → `{ shareHash, createdAt, lastUsedAt? }` (the member's one link).
- Ids are `sfs_` + 43 base64url characters (256 random bits); only the hash is stored.

## Guards

- Response `cache-control: public, max-age=300`; found links cached in the function for 5 minutes (unknown ids never cached).
- API Gateway route throttle: burst 10, 5 requests/s (whole route).
- `access-control-allow-origin: *` on this route only (plain GET, no credentials).

## Constitution

- VI. Members-Only Visibility, amended to 2.14.0 to allow exactly this opt-in link.
- III. Test-first: shared id/schema tests, handler, service and MCP tests with made-up numbers.
- IV. Infra as code: new function `public-streak-get` (+6 resources, 405 of 500) and a stage route setting.

## Out of scope

- A Settings screen for the link (MCP only for now).
- Any other public figure (best streak, week progress).
