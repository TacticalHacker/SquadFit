import type { Club, NotificationView, PointType, ReactionType, ShareRowDto, SquadFeedItem, TitleId } from "@calci/shared";

/**
 * Feature 013: every squad-area phrase in one place, written for someone who has never been to a gym. Always with
 * units; never "e1RM". Tweak wording here, not in components.
 */

const nf = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const plural = (n: number, one: string, many = `${one}s`) => `${nf.format(n)} ${n === 1 ? one : many}`;

export const num = (n: number) => nf.format(n);
export const kg = (n: number) => `${nf.format(n)} kg`;
export const signedKg = (n: number) => `${n >= 0 ? "+" : "−"}${kg(Math.abs(n))}`;
export const minutes = (n: number) => `${Math.round(n)} min`;
export const stepsADay = (n: number) => `${nf.format(Math.round(n))} steps a day`;
export const workouts = (n: number) => plural(n, "workout");
export const liftsImproved = (n: number) => `${plural(n, "lift")} improved`;

/** Profile: "8% more than last week", "8% less than last week so far", "Same as last week"; null without last week. */
export function weekCompare(thisWeek: number, lastWeek: number): string | null {
  if (lastWeek <= 0) return null;
  const pct = Math.round(((thisWeek - lastWeek) / lastWeek) * 100);
  if (pct === 0) return "Same as last week";
  return pct > 0 ? `${pct}% more than last week` : `${-pct}% less than last week so far`;
}

/** Feature 024 badge: "9-day streak"; empty at 0 (FR-027: a zero streak is never shown). */
export const streakDays = (n: number) => (n > 0 ? `${nf.format(n)}-day streak` : "");
export const daysThisWeek = (days: number, target: number) => `${days} of ${target} this week`;
export const moreBySunday = (n: number) => `${n} more by Sunday`;
export const streakEnded = (n: number) => `Streak ended at ${plural(n, "day")}`;
export const streakDaysValue = (n: number) => plural(n, "day");
/** Workouts header pill (compact): "2/4", "2 more by Sun". */
export const weekFraction = (days: number, target: number) => `${days}/${target}`;
export const moreBySun = (n: number) => `${n} more by Sun`;
/** Gym tab: "Repeat Back day (Mon 30) · 5 exercises". */
export const repeatLabel = (group: string, day: string, n: number) => `Repeat ${group} day (${day}) · ${plural(n, "exercise")}`;
export const workoutsThisWeek = (days: number, target: number) => `${days} of ${target} workouts this week`;

export const estMax = (n: number) => `Estimated max: about ${kg(n)}`;
export const aboutKg = (n: number) => `about ${kg(n)}`;

export const monthName = (ym: string) =>
  new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${ym}-01T00:00:00Z`));
export const shortDate = (d: string) =>
  new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/** Heatmap readout: "Mon, Nov 23 · 39 min · ~240 kcal" (burned is always "~"); rest days say so. */
export function heatDayLine(c: { date: string; level: number; minutes: number; kcal?: number }): string {
  const day = new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${c.date}T00:00:00Z`));
  if (c.level === 0) return `${day} · Rest day`;
  return [day, `${nf.format(c.minutes)} min`, ...(c.kcal !== undefined ? [`~${nf.format(c.kcal)} kcal`] : [])].join(" · ");
}
export const heatSummary = (trained: number, weeks: number) => `${trained} workout ${trained === 1 ? "day" : "days"} in ${weeks} weeks`;
export const HEAT_LEGEND = ["Rest", "Under 20 min", "20–39 min", "40–59 min", "60 min or more"] as const;

// ---------------------------------------------------------------- explanations behind (i)

export const INFO = {
  estMax: "The most you could likely lift once, worked out from your sets.",
  totalLifted: "Total weight lifted = every rep's weight added together.",
  burnedAdjusted: "Estimated. Smartwatches often overcount gym calories, so we adjust it down.",
  burned: "Estimated from your workouts.",
} as const;

// ---------------------------------------------------------------- clubs

export const CLUB_LABEL: Record<Club, string> = {
  club225: "225 kg Club",
  club300: "300 kg Club",
  club400: "400 kg Club",
  club450: "450 kg Club (1000 lb)",
  club500: "500 kg Club",
};
export const CLUB_SHORT: Record<Club, string> = { club225: "225", club300: "300", club400: "400", club450: "450", club500: "500" };
export const CLUB_INFO = "Bench press, squat and deadlift estimated maxes added together (est.).";

// ---------------------------------------------------------------- weekly league (feature 026)

const POINT_WORDS: Record<PointType, (n: number) => string> = {
  workout_day: (n) => plural(n, "day"),
  target: () => "target",
  extra_day: (n) => plural(n, "extra day"),
  pr: (n) => plural(n, "PR"),
  steps_day: (n) => plural(n, "steps day"),
  protein_day: (n) => plural(n, "protein day"),
  streak_bonus: () => "streak bonus",
};

export const LEAGUE_COPY = {
  heading: "This week",
  notStarted: "Not started this week",
  pastWeeks: "Past weeks",
  lastWeek: "Last week's podium",
  joinRival: "Log a workout to join this week's league.",
  joinStrip: "Log today to join the league",
  outOfReach: "Out of reach this week · next week starts Monday",
  hidden: "You're hidden, so you're not ranked. Your points still count for you.",
  breakdownTitle: "Points this week",
  noPoints: "No points yet this week.",
  info: "Points for showing up and beating your own numbers: 10 a workout day, 25 for your weekly target, 5 for up to 2 extra days, 15 a PR (after 3 sessions of that lift), 5 for 8,000 steps or your protein goal. Never for how much you lift.",
  titleRace: "Title race",
  records: "All-time records",
  formerMember: "Former member",
  noWinner: "No winner",
  champion: "Last week's champion",
} as const;

export const pts = (n: number) => `${nf.format(n)} ${n === 1 ? "pt" : "pts"}`;
/** "Mon 30 Nov – Sun 6 Dec". */
export const leagueWeekLabel = (start: string, end: string) => `${weekdayDate(start)} – ${weekdayDate(end)}`;
const weekdayDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** "ends in 1d 15h", or minutes in the last 6 hours ("ends in 5h 40m"). */
export function endsInLabel(endsAt: string, now: Date): string {
  const ms = Math.max(0, Date.parse(endsAt) - now.getTime());
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (h >= 24) return `ends in ${Math.floor(h / 24)}d ${h % 24}h`;
  return h >= 6 ? `ends in ${h}h` : `ends in ${h}h ${m}m`;
}

/** "12 behind Amit" / "8 ahead of Roshan". */
export const gapLine = (g: { name: string; points: number; direction: "behind" | "ahead" }) =>
  g.direction === "behind" ? `${nf.format(g.points)} behind ${g.name}` : `${nf.format(g.points)} ahead of ${g.name}`;

/** "4 days 40 · target 25 · 3 PRs 45". */
export const breakdownLine = (b: readonly { type: PointType; count: number; points: number }[]) =>
  b.map((x) => `${POINT_WORDS[x.type](x.count)} ${nf.format(x.points)}`).join(" · ");
export const breakdownItem = (x: { type: PointType; count: number }) => POINT_WORDS[x.type](x.count);

/** ▲2 / ▼1 / — as text for screen readers. */
export const movementLabel = (m: number | null) => (m === null || m === 0 ? "No change since yesterday" : m > 0 ? `Up ${m} since yesterday` : `Down ${-m} since yesterday`);

const PATH_WORDS: Record<"workout_day" | "pr" | "steps_day" | "protein_day", (n: number) => string> = {
  workout_day: (n) => plural(n, "workout"),
  pr: (n) => plural(n, "PR"),
  steps_day: (n) => plural(n, "steps day"),
  protein_day: (n) => plural(n, "protein day"),
};
/** "1 workout (+10) and 1 PR (+15) gets you there." */
export const rivalPathLine = (path: readonly { type: keyof typeof PATH_WORDS; count: number; points: number }[]) =>
  `${andList(path.map((p) => `${PATH_WORDS[p.type](p.count)} (+${nf.format(p.points)})`))} gets you there.`;
export const catchLine = (name: string, gap: number) => `Catch ${name} · ${pts(gap)}`;
export const leadLine = (name: string, gap: number) => `${name} is ${pts(gap)} behind you`;

/** Workouts strip: "#2 this week · 12 behind Amit". */
export function stripLeagueLine(l: { rank: number | null; above: { name: string; gap: number } | null; leadOver: { name: string; gap: number } | null }): string {
  if (l.rank === null) return LEAGUE_COPY.joinStrip;
  if (l.above) return `#${l.rank} this week · ${nf.format(l.above.gap)} behind ${l.above.name}`;
  if (l.leadOver) return `#${l.rank} this week · ${nf.format(l.leadOver.gap)} ahead of ${l.leadOver.name}`;
  return `#${l.rank} this week`;
}
/** Toast after a save: "+25 pts · you're #1". */
export const leagueToast = (l: { added: number; rank: number | null; rankChanged: boolean }) =>
  `${l.added > 0 ? "+" : "−"}${pts(Math.abs(l.added))}${l.rankChanged && l.rank !== null ? ` · you're #${l.rank}` : ""}`;

export const TITLE_NAME: Record<TitleId, string> = {
  consistent: "Most Consistent",
  ironStreak: "Iron Streak",
  prMachine: "PR Machine",
  biggestLeap: "Biggest Leap",
  stepLord: "Step Lord",
  proteinPro: "Protein Pro",
  leagueChamp: "League Champ",
};
/** The value next to a title-race name: "8", "16 days", "+12%". */
export function titleValue(t: TitleId, v: number): string {
  if (t === "biggestLeap") return `+${nf.format(v)}%`;
  if (t === "ironStreak") return plural(v, "day");
  if (t === "leagueChamp") return plural(v, "crown");
  return nf.format(v);
}
export const crownsLine = (n: number) => `×${nf.format(n)}`;

const andList = (xs: readonly string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

export const RECORD_LABEL = {
  liftBench: "Bench press: heaviest estimated max",
  liftSquat: "Squat: heaviest estimated max",
  liftDeadlift: "Deadlift: heaviest estimated max",
  liftOhp: "Overhead press: heaviest estimated max",
  big3: "Best Big 3 total (est.)",
  longestStreak: "Longest streak",
  monthWorkouts: "Most workouts in a month",
  monthPrJump: "Biggest PR jump in a month",
  monthImproved: "Most lifts improved in a month",
  monthSteps: "Highest monthly step average",
} as const;

/** Short names for the "Up for grabs" line. */
export const RECORD_SHORT: Record<keyof typeof RECORD_LABEL, string> = {
  liftBench: "bench press",
  liftSquat: "squat",
  liftDeadlift: "deadlift",
  liftOhp: "overhead press",
  big3: "Big 3 total",
  longestStreak: "longest streak",
  monthWorkouts: "most workouts in a month",
  monthPrJump: "biggest PR jump",
  monthImproved: "most lifts improved in a month",
  monthSteps: "best step month",
};
export const upForGrabs = (ids: readonly (keyof typeof RECORD_LABEL)[]) => {
  const list = andList(ids.map((id) => RECORD_SHORT[id]));
  return `Up for grabs: ${list.charAt(0).toUpperCase()}${list.slice(1)}`;
};

export function recordValue(id: keyof typeof RECORD_LABEL, value: number, liftName: string | null): string {
  if (id === "longestStreak") return streakDaysValue(value);
  if (id === "monthWorkouts") return workouts(value);
  if (id === "monthSteps") return stepsADay(value);
  if (id === "monthPrJump") return `${signedKg(value)}${liftName ? ` · ${liftName}` : ""}`;
  if (id === "monthImproved") return liftsImproved(value);
  return aboutKg(value);
}

// ---------------------------------------------------------------- feed

/** The sentence after the member's name (the name itself is rendered as a link). */
export function feedLine(i: SquadFeedItem): string {
  if (i.kind === "pr" && i.pr?.type === "reps") {
    const gain = i.pr.gainReps ? ` (+${plural(i.pr.gainReps, "rep")})` : "";
    return ` hit a rep PR on ${i.pr.exerciseName}: ${kg(i.pr.weightKg)} × ${plural(i.pr.reps, "rep")}${gain}`;
  }
  if (i.kind === "pr" && i.pr) {
    const gain = i.pr.gainKg ? ` (${signedKg(i.pr.gainKg)})` : "";
    return ` hit a new PR on ${i.pr.exerciseName}: ${kg(i.pr.weightKg)} × ${plural(i.pr.reps, "rep")}${gain}`;
  }
  if (i.kind === "badge" && i.club) return ` joined the ${CLUB_LABEL[i.club]} 👑`;
  if (i.kind === "streak_week") return i.week && i.week > 1 ? ` hit the workout goal ${i.week} weeks in a row` : " hit the workout goal this week";
  if (i.kind === "protein_streak") return " hit the protein goal 7 days in a row";
  if (i.kind === "step_streak") return " hit the step goal 7 days in a row";
  if (i.kind === "workout_day" && i.workout) return ` · ${sessionCardLine(i.workout)}`;
  if (i.kind === "workout_day") return " worked out";
  if (i.kind === "league_pass" && i.league?.passed) return ` passed ${i.league.passed.displayName}${i.league.rank ? ` → #${i.league.rank}` : ""}`;
  if (i.kind === "league_champion") return " is this week's league champion";
  if (i.kind === "title" && i.title) return ` earned ${TITLE_NAME[i.title.title as TitleId] ?? i.title.title}`;
  return " logged their first workout";
}

/** Feature 026 session card: "Chest day · 6 exercises · 3 PRs". */
export const sessionCardLine = (w: { label: string | null; exerciseCount: number; prs: readonly unknown[] }) =>
  [w.label, exercisesCount(w.exerciseCount), w.prs.length ? plural(w.prs.length, "PR") : null].filter(Boolean).join(" · ");

// ---------------------------------------------------------------- workouts and sets

const DUMBBELL_IDS = new Set(["gx-hammer-curl", "gx-lateral-raises"]);
/** Dumbbell lifts are logged per dumbbell (research R10). */
export const isDumbbell = (id: string, name: string) => DUMBBELL_IDS.has(id) || /dumbbell/i.test(name);
const w = (n: number, perDumbbell: boolean) => `${kg(n)}${perDumbbell ? " per dumbbell" : ""}`;

/** "3 sets of 10 reps at 15 kg" or "3 sets · 25 kg → 30 kg → 35 kg · 10 reps each". Completed sets only. */
export function setSummary(sets: readonly { weightKg: number; reps: number; completed: boolean }[], perDumbbell: boolean): string {
  const done = sets.filter((s) => s.completed);
  if (done.length === 0) return "No sets finished";
  const n = plural(done.length, "set");
  const sameW = done.every((s) => s.weightKg === done[0]!.weightKg);
  const sameR = done.every((s) => s.reps === done[0]!.reps);
  if (done.every((s) => s.weightKg === 0)) {
    return sameR ? `${n} of ${plural(done[0]!.reps, "rep")}` : `${n} · ${done.map((s) => s.reps).join(", ")} reps`;
  }
  if (sameW && sameR) return `${n} of ${plural(done[0]!.reps, "rep")} at ${w(done[0]!.weightKg, perDumbbell)}`;
  const reps = sameR ? `${plural(done[0]!.reps, "rep")} each` : `${done.map((s) => s.reps).join(", ")} reps`;
  if (sameW) return `${n} at ${w(done[0]!.weightKg, perDumbbell)} · ${reps}`;
  return `${n} · ${done.map((s) => kg(s.weightKg)).join(" → ")}${perDumbbell ? " per dumbbell" : ""} · ${reps}`;
}

export const bestSet = (weightKg: number, reps: number, perDumbbell = false) => `Best: ${w(weightKg, perDumbbell)} × ${plural(reps, "rep")}`;
export const bestRepsLine = (reps: number) => `Best: ${plural(reps, "rep")}`;
export const heaviestLift = (name: string | null, weightKg: number, reps: number) => `Heaviest lift: ${name ? `${name} ` : ""}${kg(weightKg)} × ${plural(reps, "rep")}`;
export const cardioLine = (name: string, mins: number) => `${name} · ${minutes(mins)}`;
export function sessionLine(mins: number, exercises: number, liftedKg: number): string {
  return [minutes(mins), plural(exercises, "exercise"), ...(liftedKg > 0 ? [`lifted ${kg(liftedKg)} in total`] : [])].join(" · ");
}

// ---------------------------------------------------------------- nutrition

export const burned = (n: number) => `Burned about ${nf.format(Math.round(n))} calories`;
export const ate = (n: number, target: number | null) => (target ? `Ate ${nf.format(n)} of ${nf.format(target)} calories` : `Ate ${nf.format(n)} calories`);
export const protein = (g: number, target: number | null) => (target ? `Protein: ${nf.format(g)} g of ${nf.format(target)} g goal` : `Protein: ${nf.format(g)} g`);
export const carbsFat = (carbs: number, fat: number) => `Carbs: ${nf.format(carbs)} g · Fat: ${nf.format(fat)} g`;

// ---------------------------------------------------------------- share card (feature 016)

/** "Wed, 18 Nov". */
export function shareDate(d: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).formatToParts(new Date(`${d}T00:00:00Z`));
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("weekday")}, ${get("day")} ${get("month")}`;
}
export const exercisesCount = (n: number) => plural(n, "exercise");
export const stepsCount = (n: number) => plural(Math.round(n), "step");
export const moreRows = (n: number) => `+${nf.format(n)} more`;
/** "60 kg × 10", "22.5 kg per dumbbell × 10", "12 reps" (bodyweight), "5 min". */
export function shareRowValue(r: ShareRowDto): string {
  if (r.kind === "minutes") return minutes(r.minutes);
  if (r.top.weightKg === 0) return plural(r.top.reps, "rep");
  return `${w(r.top.weightKg, isDumbbell(r.exerciseId, r.name))} × ${nf.format(r.top.reps)}`;
}
export const shareRow = (r: ShareRowDto) => `${r.name} · ${shareRowValue(r)}`;
/** "82.5 kg × 5 (+2.5 kg)". */
export const sharePrValue = (p: { weightKg: number; reps: number; gainKg: number | null }) =>
  `${kg(p.weightKg)} × ${nf.format(p.reps)}${p.gainKg ? ` (${signedKg(p.gainKg)})` : ""}`;
export const NEW_PB = "New personal best";
/** "9-day streak", else "2 of 4 workouts this week". */
export const shareStreak = (s: { days: number; weekDays: number; target: number }) => (s.days > 0 ? streakDays(s.days) : workoutsThisWeek(s.weekDays, s.target));
export const SHARE_SITE = "squadfit.roshansidequest.com";
export const SHARE_HINT = "Save the image, then add it to your Instagram Story.";
export const PHOTO_STAYS = "Your photo stays on your phone.";
export const PHOTO_ERROR = "Couldn't open this photo. Try a JPEG or a screenshot.";
export const HIDDEN_POST = "You're hidden from the squad, so you can't post.";

/* Feature 014: bodyweight card and chart. */
export const WEIGHT_COPY = {
  title: "Bodyweight",
  log: "Log weight",
  save: "Save",
  none: "No weigh-ins yet",
  emptyRange: "No weigh-ins in this period",
  average: "AVERAGE",
  range: "RANGE",
  weight: "WEIGHT",
  trend: "7-day trend",
  dayEntries: "Logged this day",
  dayEmpty: "Nothing logged this day yet",
  // Feature 017: squad view.
  me: "Me",
  squad: "Squad",
  squadTrend: "See the squad's trend",
  change: "CHANGE",
  squadEmpty: "Nobody sharing has 2 weigh-ins in this period yet",
  notSharing: "You're not sharing your weight trend, so the squad doesn't see your line.",
  shareInfo: "Members who share appear as kg gained or lost since their first weigh-in in the period, never their actual weight.",
} as const;

/** Signed kg change, always one decimal: "−1.3 kg", "+0.4 kg", "0.0 kg". */
export const weightChange = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)} kg`;

/** Always one decimal: "78.0 kg". */
export const weightKg = (n: number) => `${n.toFixed(1)} kg`;
export const weightRange = (min: number, max: number) => (min === max ? weightKg(min) : `${min.toFixed(1)}–${max.toFixed(1)} kg`);

const utcDate = (d: string) => new Date(`${d}T00:00:00Z`);
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" });
const dmy = fmt({ day: "numeric", month: "short", year: "numeric" });
const dm = fmt({ day: "numeric", month: "short" });
const wdmy = fmt({ weekday: "short", day: "numeric", month: "short", year: "numeric" });

/** "Tue 24 Nov 2026", "1–24 Nov 2026", "25 Oct – 23 Nov 2026", "1 Dec 2025 – 24 Nov 2026". */
export function weightSpan(start: string, end: string): string {
  if (start === end) return wdmy.format(utcDate(start)).replace(",", "");
  if (start.slice(0, 7) === end.slice(0, 7)) return `${+start.slice(8, 10)}–${dmy.format(utcDate(end))}`;
  if (start.slice(0, 4) === end.slice(0, 4)) return `${dm.format(utcDate(start))} – ${dmy.format(utcDate(end))}`;
  return `${dmy.format(utcDate(start))} – ${dmy.format(utcDate(end))}`;
}

/** Day chip label in the quick-log sheet. */
export function weightDayLabel(date: string, today: string, yesterday: string): string {
  if (date === today) return "Today";
  if (date === yesterday) return "Yesterday";
  return fmt({ weekday: "long" }).format(utcDate(date));
}

// ---------------------------------------------------------------- PR badge (feature 019)

type PrShown = { type: "weight" | "reps" | "e1rm"; weightKg: number; reps: number; value: number; gain: number };

/** "★ New PR · 82.5 kg (+2.5 kg)", "★ Rep PR · 80 kg × 10 (+2 reps)", "★ e1RM PR · ~98 kg (+3 kg)". */
export function prBadgeText(p: PrShown): string {
  if (p.type === "weight") return `★ New PR · ${kg(p.weightKg)} (${signedKg(p.gain)})`;
  if (p.type === "reps") return `★ Rep PR · ${kg(p.weightKg)} × ${nf.format(p.reps)} (+${plural(p.gain, "rep")})`;
  return `★ e1RM PR · ~${kg(p.value)} (${signedKg(p.gain)})`;
}

/** Screen-reader sentence, read once per new PR. */
export function prAnnounce(p: PrShown): string {
  if (p.type === "weight") return `New personal record, ${nf.format(p.weightKg)} kilograms`;
  if (p.type === "reps") return `New rep record, ${plural(p.reps, "rep")} at ${nf.format(p.weightKg)} kilograms`;
  return `New estimated max, about ${nf.format(p.value)} kilograms`;
}

export const baselineLine = (volumeKg: number) => `Baseline set · ${kg(volumeKg)} volume`;
export const BIG_JUMP_HINT = "Big jump — typo?";

/** "★ 1 PR · +1,450 kg lifted · 9-day streak"; zero parts are left out. */
export function prToast(o: { prs: number; volumeKg: number | null; streakDays: number; raidKg?: number }): string {
  return [
    o.prs > 0 ? `★ ${plural(o.prs, "PR")}` : null,
    o.volumeKg ? `+${kg(o.volumeKg)} lifted` : null,
    // Feature 021: only when this save added counted kg to a raid.
    o.raidKg ? `+${kg(o.raidKg)} to raid` : null,
    streakDays(o.streakDays) || null,
  ]
    .filter(Boolean)
    .join(" · ");
}

// ---------------------------------------------------------------- squad volume raid (feature 021)

const raidDay = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone }).format(new Date(iso));

export const RAID_COPY = {
  newRaid: "New raid",
  history: "Raid history",
  manage: "Manage raid",
  cleared: "RAID CLEARED",
  sticker: "Raid Cleared",
  zeroYou: "You: 0 kg — any lift counts",
  info: "Every set you tick in the gym counts toward the squad's target. Nothing to join.",
  noHistory: "No finished raids yet.",
  lockedHint: "Locked while the raid is live, so it stays fair.",
} as const;

export const raidTotalLine = (totalKg: number, targetKg: number, pct: number) => `${num(totalKg)} / ${kg(targetKg)} · ${pct}%`;
export const raidYou = (youKg: number, pct: number, capped: boolean) => `You: ${kg(youKg)} (${pct}%)${capped ? " · capped" : ""}`;
/** Split bar (feature 021): one member's tapped segment. */
export const raidSegment = (name: string, segKg: number, sessions: number) => `${name} · ${kg(segKg)} · ${sessions} ${sessions === 1 ? "session" : "sessions"}`;
export const raidOthers = "Others";
export const raidDaysLeft = (n: number) => (n <= 1 ? "Last day" : `${n} days left`);
export const raidNext = (name: string, startsAt: string, timeZone: string) => `Next raid: ${name} · starts ${raidDay(startsAt, timeZone)}`;
export const raidEnded = (pct: number) => `Raid ended · ${pct}%`;
export const raidCancelled = (reason: string | null) => (reason ? `Raid cancelled · ${reason}` : "Raid cancelled");
export const raidDates = (startsAt: string, endsAt: string, timeZone: string) =>
  `${raidDay(startsAt, timeZone)} – ${raidDay(new Date(Date.parse(endsAt) - 1).toISOString(), timeZone)}`;
export const raidsClearedLabel = (n: number) => (n > 1 ? `${RAID_COPY.sticker} ×${n}` : RAID_COPY.sticker);
export const raidStatusLabel = { draft: "Draft", scheduled: "Scheduled", live: "Live", won: "Cleared", ended: "Ended", cancelled: "Cancelled" } as const;

// ---------------------------------------------------------------- squad on Workouts (feature 023)

export const PULSE_COPY = {
  shareDone: "Today's share done",
  prompt: "Let your squad see when you're training?",
  promptHint: "For 45 minutes after you tick a set or add an activity. You can change it in Settings.",
  turnOn: "Turn on",
  notNow: "Not now",
  setting: "Show squad when I'm training",
  settingHint: "Your squad sees \"training now\" for 45 minutes after you tick a set. Off: they only see that you trained today.",
} as const;

const tonnes = (n: number) => nf.format(Math.round(n / 100) / 10);
export const trainedTodayLine = (trained: number, total: number) => (trained >= total ? "Whole squad trained today" : `${nf.format(trained)} of ${nf.format(total)} trained today`);
/** Never includes the viewer (the caller leaves them out). */
export function trainingNowLine(names: readonly string[]): string | null {
  const [a, b] = names;
  if (!a) return null;
  if (names.length === 1) return `${a} is training now`;
  if (names.length === 2) return `${a} and ${b} are training now`;
  return `${a} +${names.length - 1} are training now`;
}
export const raidTonnesLine = (totalKg: number, targetKg: number) => `${tonnes(totalKg)} / ${tonnes(targetKg)} t`;
export const raidTodayLine = (todayKg: number, targetKg: number, daysLeft: number) =>
  `Today ${tonnes(todayKg)} / ${tonnes(targetKg)} t · ${daysLeft <= 1 ? "last day" : `${nf.format(daysLeft)} days left`}`;
export const raidGainLabel = (n: number) => `+${kg(n)}`;
export const stillToContributeLine = (n: number) => (n > 0 ? `${plural(n, "member")} still to contribute` : null);
/** A contributor row: "1,500 kg · +500 kg today". */
export const contributorLine = (totalKg: number, todayKg: number) => (todayKg > 0 ? `${kg(totalKg)} · +${kg(todayKg)} today` : kg(totalKg));

// ---------------------------------------------------------------- reaction notifications (feature 022)

// Emoji are fine here: they are the members' own reactions, not UI icons (feature 013).
export const REACTIONS: { type: ReactionType; emoji: string; label: string }[] = [
  { type: "fire", emoji: "🔥", label: "Fire" },
  { type: "muscle", emoji: "💪", label: "Strong" },
  { type: "crown", emoji: "👑", label: "Crown" },
];
export const reactionEmoji = (types: readonly ReactionType[]) => REACTIONS.filter((r) => types.includes(r.type)).map((r) => r.emoji).join("");

export const NOTIFY_COPY = {
  title: "Notifications",
  bell: (n: number) => (n > 0 ? `Notifications, ${n} unread` : "Notifications"),
  empty: "No reactions yet. When someone reacts to your workouts, you'll see it here.",
  someone: "Someone",
  whoTitle: "Reactions",
  whoButton: "See who reacted",
  whoEmpty: "No reactions yet.",
  whoError: "Couldn't load reactions. Try again.",
  unread: "New",
} as const;
export const badgeCount = (n: number) => (n > 9 ? "9+" : String(n));
export const othersCount = (n: number) => `+${plural(n, "other")}`;

/** What was reacted to, after "reacted 💪 to ". */
export function notificationTarget(item: NotificationView["item"]): string {
  if (item.kind === "pr") return item.exerciseName ? `your ${item.exerciseName} PR` : "your PR";
  if (item.kind === "workout_day") return `your workout on ${shortDate(item.date)}`;
  if (item.kind === "streak_week") return item.week && item.week > 1 ? `your ${item.week}-week streak` : "your workout week";
  if (item.kind === "badge" && item.club) return `you joining the ${CLUB_LABEL[item.club]}`;
  if (item.kind === "protein_streak") return "your 7-day protein streak";
  if (item.kind === "step_streak") return "your 7-day step streak";
  if (item.kind === "league_pass") return "your climb in the league";
  if (item.kind === "league_champion") return "your league win";
  if (item.kind === "title") return "your title";
  return "your first workout";
}
export const notificationLine = (n: NotificationView) => ` reacted ${reactionEmoji(n.types)} to ${notificationTarget(n.item)}`;
/** Workout days open the owner's profile at that day (cards carry `id="day-<date>"`); everything else the feed. */
export const notificationHref = (item: NotificationView["item"]) => (item.kind === "workout_day" ? `/squad/${item.ownerId}#day-${item.date}` : "/squad/feed");

export function timeAgo(iso: string, now: Date): string {
  const s = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86_400) return plural(Math.floor(s / 86_400), "day") + " ago";
  return shortDate(iso.slice(0, 10));
}

// ---------------------------------------------------------------- unticked sets (feature 025)

export const UNTICKED_COPY = {
  body: "Only ticked sets count.",
  done: "Mark done",
  draft: "Keep as draft",
  discard: "Discard",
  nothingToSave: "Tick the sets you did, then save.",
  review: "Review",
  dismissReview: "Dismiss",
} as const;
/** Leave prompt title: "2 sets not ticked". */
export const untickedTitle = (n: number) => `${plural(n, "set")} not ticked`;
/** Exercise row label: "2 not ticked". */
export const notTickedLabel = (n: number) => `${nf.format(n)} not ticked`;
/** Morning line: "Yesterday: 3 sets not ticked". */
export const draftReviewLine = (date: string, yesterday: string, n: number) =>
  `${weightDayLabel(date, "", yesterday)}: ${untickedTitle(n)}`;
