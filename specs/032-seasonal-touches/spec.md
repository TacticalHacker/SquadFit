# Feature Specification: Seasonal touches (December / New Year)

**Feature Branch**: `032-seasonal-touches`

**Created**: 2026-12-11

**Status**: Draft

## Clarifications

### Session 2026-12-11

- Q: Which audit findings ship with this feature? → A: A1, A3, A4, A6 (the chrome around the seasonal
  touches); A2 and A5 deferred.
- Q: Where do the seasonal touches appear? → A: Signed-in app only.
- Q: How strong should the season feel? → A: Members should feel it is Christmas and New Year month as
  soon as they open the app: gold string lights under the header, a short gold snowfall on each page load, a
  seasonal logo mark (tree, then sparkle) and a personal greeting with emoji on Workouts. Gold only (no
  red/green). Emoji, the tree icon and the twinkle/snow motion are a one-season exception to the theme
  rules.

- Q: (follow-up) Should the snow keep falling, and can it be switched off? → A: It falls continuously
  behind the page content, and a snowflake switch in the header turns it off. This replaces the 4-second
  burst in User Story 3.

**Input**: User description: "Audit the UI, styling, and top navbar, then suggest very minimalist December/New Year touches that fit the existing dark gold theme."

The audit is in [audit.md](audit.md). This spec covers the seasonal touches it led to and the audit
findings that ship with them.

## Season phases

All dates are the member's own local date (profile timezone).

| Phase | Dates | Logo mark | Greeting emoji |
|---|---|---|---|
| Christmas | 1–26 December | small Christmas tree | 🎄 |
| New Year | 27 December – 1 January | sparkle | ✨ (🎆 on 1 January) |
| Off | 2 January – 30 November | none | none |

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The app looks festive on every screen (Priority: P1)

During December a member opens any signed-in page and sees a row of small gold "string lights" along
the bottom edge of the top bar, a few of them slowly twinkling, and a small gold Christmas tree after the
"SquadFit" wordmark. From 27 December the tree becomes a sparkle for New Year week. On 2 January it is
all gone without anyone doing anything.

**Why this priority**: It is visible on every page for the whole season, so it carries most of the
"it's Christmas and New Year month" feeling on its own.

**Independent Test**: With the member's local date on 15 December, open any signed-in page in light and
dark mode: lights and tree show. On 28 December: lights and sparkle. On 2 January: header matches today's.

**Acceptance Scenarios**:

1. **Given** the member's local date is 1–26 December, **When** any signed-in page loads, **Then** the
   header shows the gold string lights and a gold tree mark after the wordmark.
2. **Given** the local date is 27 December – 1 January, **When** a page loads, **Then** the lights show
   and the mark is a gold sparkle.
3. **Given** the local date is outside the season, **When** a page loads, **Then** the header looks
   exactly as it does before this feature.
4. **Given** the member's local date differs from the server's UTC date, **When** the page loads,
   **Then** the member's own local date decides the phase.
5. **Given** the member's device asks for reduced motion, **When** a page loads, **Then** the lights
   show but do not twinkle.
6. **Given** a screen reader user, **When** they move through the header, **Then** neither the lights
   nor the mark are announced and the wordmark reads as before.

---

### User Story 2 - A personal greeting on Workouts (Priority: P1)

Through the season a member opening Workouts for today sees one short greeting line under the day
navigation, with an emoji and their own name on the special days:

- Most days: "🎄 December · 20 days left in 2026" (✨ in New Year week)
- 24 and 25 December: "🎄 Merry Christmas, Amit"
- 31 December: "✨ Last session of 2026?"
- 1 January: "🎆 Happy New Year, Amit. First session of 2027."

They can hide it, and it stays hidden for the rest of that day on that device.

**Why this priority**: The greeting is what makes the season personal and ties it to training; it is
on the screen members open most.

**Independent Test**: Set the local date to 11, 25 and 31 December and 1 January; open Workouts (both
tabs) for today and check the wording; hide it, reload, check it stays hidden; open a past day, check
there is no greeting.

**Acceptance Scenarios**:

1. **Given** a local date in the season that is not 24/25/31 December or 1 January, **When** the member
   opens Workouts for today, **Then** the greeting shows the phase emoji and "December · N days left in
   <year>", where N is the number of days from today to 31 December (1 on 30 December).
2. **Given** the local date is 24 or 25 December, **When** they open Workouts, **Then** the greeting is
   "🎄 Merry Christmas, <display name>".
3. **Given** the local date is 31 December, **Then** the greeting is "✨ Last session of <year>?".
4. **Given** the local date is 1 January, **Then** the greeting is "🎆 Happy New Year, <display name>.
   First session of <year>." with the new year.
5. **Given** the member hid the greeting, **When** they reload or return the same local day on the same
   device, **Then** it stays hidden; the next day it shows again.
6. **Given** the member is viewing a past day, **Then** no greeting is shown.

---

### User Story 3 - Gold snow falls behind the app (Priority: P2)

Through the season soft gold flakes drift down behind the page while a member uses SquadFit. A snowflake
switch in the header turns the snow off, and it stays off on that device until they turn it on again.

**Why this priority**: It is what makes the app feel like winter, but it is decoration, so it ranks after
the lights, mark and greeting and must be easy to switch off.

**Independent Test**: Open any signed-in page in December: snow falls behind the content. Tap the
snowflake switch: it stops. Reload: it stays off. Tap again: it returns.

**Acceptance Scenarios**:

1. **Given** the season is on and the member has not switched snow off on this device, **When** a
   signed-in page shows, **Then** gold flakes fall continuously behind cards and text.
2. **Given** snow is falling, **When** the member taps the header switch, **Then** the snow disappears at
   once, and stays off after navigating or reloading.
3. **Given** snow is falling, **When** the member taps a button or link, **Then** the tap works as if the
   flakes were not there.
4. **Given** reduced motion is on, **Then** the flakes appear still, and the switch still shows or hides
   them.
5. **Given** the season is off, **Then** there is no snow and no switch.

---

### User Story 4 - The app chrome looks finished (Priority: P3)

A member on a phone in dark mode sees the browser bar match the espresso page, the header and bottom bar
use the same surface and press colour, and the page no longer jumps when the header appears on load.

**Why this priority**: These audit findings would make the seasonal header look out of place (a seam
right above the lights, a jump on load). They are not seasonal, so they rank last.

**Independent Test**: Open the app on a phone in light and dark mode and compare the browser bar, header
and bottom bar; reload on a slow connection and watch for a jump.

**Acceptance Scenarios**:

1. **Given** a phone in dark mode, **When** a signed-in page loads, **Then** the browser bar colour
   matches the page colour (and likewise in light mode).
2. **Given** a phone, **When** any signed-in page shows, **Then** the header and bottom bar have the same
   background, and their buttons give the same press colour.
3. **Given** a slow load, **When** the session is still loading, **Then** a header-shaped placeholder and
   the bottom bar are shown, and the content does not shift when the real header replaces it.

---

### Edge Cases

- Member who has not finished setup: the app shell is not shown, so no seasonal element shows.
- Travelling across midnight on 31 December: the phase follows the profile timezone, like "today"
  everywhere else, and updates on the next page load (no live clock).
- Display name with emoji or a very long name: the greeting wraps to two lines at most and never pushes
  the day navigation off screen.
- Narrow phones (320 px): the logo mark and lights never push the bell, settings or avatar off the row.
- Storage blocked on the device (private mode): the greeting and snowfall may show again; nothing breaks.
- The year in the greeting comes from the member's local date (31 Dec 2026 says 2026, 1 Jan 2027 says 2027).
- Share images, the landing page, squad feed, notifications, public responses and AI coach output are
  unchanged by the season (FR-013).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The season MUST run from 1 December to 1 January inclusive, split into the Christmas and New
  Year phases in "Season phases", judged on the member's own local date from their profile timezone and
  decided on the server.
- **FR-002**: During the season the header MUST show a row of small gold dots along its bottom edge
  ("string lights"); a few dots at a time MUST slowly brighten and dim (opacity only). With reduced
  motion the dots MUST stay still.
- **FR-003**: During the season the header MUST show a small gold mark after the wordmark: a Christmas
  tree in the Christmas phase, a sparkle in the New Year phase.
- **FR-004**: The lights and mark MUST be decorative only: hidden from assistive technology, not
  focusable and not tappable.
- **FR-005**: Outside the season the header MUST render exactly as before this feature.
- **FR-006**: During the season the Workouts page (both tabs) for today MUST show one greeting line under
  the day navigation with the wording in User Story 2; the countdown N is the number of days from today
  to 31 December; names are the member's own display name.
- **FR-007**: A hidden greeting MUST stay hidden for the rest of that local day on that device; the
  dismissal is kept on the device only and never sent to the server.
- **FR-008**: During the season gold snow MUST fall continuously behind the page content and MUST NOT
  block taps. A header switch (labelled, with its on/off state exposed to assistive technology) MUST turn
  it off and on; the choice is kept on the device only, and snow is on by default. With reduced motion the
  flakes MUST stay still.
- **FR-009**: Seasonal touches MUST use only the existing gold accent and neutral theme colours (no red,
  green or new colours), no gradients, glows, blur, confetti, sound or scale motion. As a one-season
  exception to the theme rules they MAY use emoji in the greeting text, the tree icon, and the
  opacity/drift motion of the lights and snowfall.
- **FR-010**: Seasonal touches MUST NOT change any score, streak, league point, feed item, notification
  or anything another member can see.
- **FR-011**: All seasonal wording MUST live in the app's single wording file with the rest of the copy.
- **FR-012**: The audit findings that ship with this feature are A1 (header and phone bottom bar share
  one background), A3 (one press colour and one shared style for header and bottom-bar buttons), A4
  (browser theme colour matches the page in light and dark mode) and A6 (header-shaped loading
  placeholder, so content does not shift). A2 and A5 stay in the audit for later.
- **FR-013**: The seasonal touches appear only in the signed-in app. The public landing page,
  share-card images, squad feed, notifications, public responses and AI coach output are unchanged.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: During the season, every signed-in page shows at least one seasonal element (lights and
  logo mark) without a member doing anything.
- **SC-002**: On 2 January (member's local date) no seasonal element appears anywhere, with no release
  or manual switch needed.
- **SC-003**: In a check across 5 time zones around 26/27 December and 31 December / 1 January, 100% of
  members see the phase and greeting that match their own local date.
- **SC-004**: One tap stops the snow, the choice survives a reload, and the snow never blocks a tap.
- **SC-005**: Every seasonal graphic meets WCAG AA for non-text contrast (3:1) against its background in
  light and dark mode, and the greeting text meets AA for text (4.5:1).
- **SC-006**: Zero changes to points, streaks, feed items or anything visible to other members, verified
  by comparing them before and after the season.

## Assumptions

- The season ends by itself on 2 January and the greeting can be hidden each day. The only switch is for
  the snowfall; it is per device, not a profile setting.
- Dates, phases and wording are fixed in code for this season; making them admin-editable is out of scope.
- Logo marks come from the existing icon set (a tree and a four-point sparkle).
- "Gold only" keeps SquadFit's look; the Christmas feel comes from the shapes (lights, tree, snow) and
  emoji, not from red and green.
- Light mode gets the same touches in its amber accent shade; both modes share one design.
- A "2026 year in review" card and seasonal share-image frames were considered and left out; they can be
  separate features.
- Depends on the existing profile timezone and display name, and on the existing per-device storage
  pattern used for other once-a-day lines (for example the draft review line).
