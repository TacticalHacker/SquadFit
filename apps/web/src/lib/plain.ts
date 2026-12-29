import { formatSetShort, isOneArm, variantOf, type SetVariant } from "@calci/shared";
import type { BiomarkerKey, Club, NotificationView, PointType, RaceCaption, RaceGap, ReactionType, ShareRowDto, SquadFeedItem, TitleId, WrappedRoast, WrappedWeek, SquadRoleId } from "@calci/shared";
import type { ClassType, Focus, Intensity } from "@calci/shared";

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
/** Feature 045: over the day strip, "2 of 4 days this week". */
export const weekDaysLine = (days: number, target: number) => `${days} of ${target} days this week`;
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
  yourWeek: "Your week",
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
/** Toast after a save: "+25 pts · you're #1"; a PR from the same save leads it ("★ 1 PR · +40 pts"). */
export const leagueToast = (l: { added: number; rank: number | null; rankChanged: boolean }, prs = 0) =>
  `${prs > 0 ? `★ ${plural(prs, "PR")} · ` : ""}${l.added > 0 ? "+" : "−"}${pts(Math.abs(l.added))}${l.rankChanged && l.rank !== null ? ` · you're #${l.rank}` : ""}`;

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
  // Feature 027: program moments (joined, 7/14-day milestones, cleared); never a goal or weight.
  if ((i.kind === "program_joined" || i.kind === "program_milestone" || i.kind === "program_cleared") && i.program)
    return ` ${programMomentLine(i.kind, i.program.name, i.program.days)}`;
  return " logged their first workout";
}

/** Feature 026 session card: "Chest day · 6 exercises · 3 PRs". */
export const sessionCardLine = (w: { label: string | null; exerciseCount: number; prs: readonly unknown[] }) =>
  [w.label, exercisesCount(w.exerciseCount), w.prs.length ? plural(w.prs.length, "PR") : null].filter(Boolean).join(" · ");

// ---------------------------------------------------------------- workouts and sets

type Lifted = SetVariant & { weightKg: number; reps: number };
const perDumbbell = (v: SetVariant) => v.equipment === "dumbbell" && !isOneArm(v);
const w = (n: number, v: SetVariant) => `${kg(n)}${perDumbbell(v) ? " per dumbbell" : ""}`;
const repWord = (n: number, v: SetVariant) => `${plural(n, "rep")}${isOneArm(v) ? " per arm" : ""}`;

/** "3 sets of 10 reps at 15 kg" or "3 sets · 25 kg → 30 kg → 35 kg · 10 reps each". Completed sets only. */
export function setSummary(sets: readonly (Lifted & { completed: boolean })[]): string {
  const done = sets.filter((s) => s.completed);
  if (done.length === 0) return "No sets finished";
  const first = done[0]!;
  const n = plural(done.length, "set");
  // Sets done differently (equipment or arms) are listed one by one.
  if (new Set(done.map((s) => variantOf(s))).size > 1) return `${n} · ${done.map(formatSetShort).join(", ")}`;
  const arm = isOneArm(first) ? " per arm" : "";
  const sameW = done.every((s) => s.weightKg === first.weightKg);
  const sameR = done.every((s) => s.reps === first.reps);
  if (done.every((s) => s.weightKg === 0)) {
    return sameR ? `${n} of ${repWord(first.reps, first)}` : `${n} · ${done.map((s) => s.reps).join(", ")} reps${arm}`;
  }
  if (sameW && sameR) return `${n} of ${repWord(first.reps, first)} at ${w(first.weightKg, first)}`;
  const reps = sameR ? `${repWord(first.reps, first)} each` : `${done.map((s) => s.reps).join(", ")} reps${arm}`;
  if (sameW) return `${n} at ${w(first.weightKg, first)} · ${reps}`;
  return `${n} · ${done.map((s) => kg(s.weightKg)).join(" → ")}${perDumbbell(first) ? " per dumbbell" : ""} · ${reps}`;
}

export const bestSet = (s: Lifted) => `Best: ${w(s.weightKg, s)} × ${repWord(s.reps, s)}`;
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
  return `${w(r.top.weightKg, r.top)} × ${nf.format(r.top.reps)}${isOneArm(r.top) ? "/arm" : ""}`;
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

/** Feature 045 (mockup): over the Log button before the PR set is logged. "82.5 kg × 8 would be a new PR". */
export function prHintText(p: PrShown): string {
  const set = `${kg(p.weightKg)} × ${nf.format(p.reps)}`;
  return p.type === "e1rm" ? `${set} would be a new best estimate` : `${set} would be a new PR`;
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

/** Feature 045 (Squad mockup): the page header, the league switch and the squad goal card (the live raid). */
export const SQUAD_PAGE_COPY = {
  eyebrow: (members: number) => `Your squad · ${members} ${members === 1 ? "member" : "members"}`,
  heading: "Squad",
  thisWeek: "This week",
  pastWeeks: "Past weeks",
  goalNote: "Every colour is one person.",
  goalLink: "See the raid",
  leaderboard: "Leaderboard",
  streak: "Streak",
  points: "Points",
  workoutDays: (n: number) => `${n} workout ${n === 1 ? "day" : "days"}`,
} as const;

/** Feature 045 (You mockup): the profile's streak card, week rings and PR list. */
export const PROFILE_COPY = {
  you: "You",
  since: (date: string) => `Member since ${date}`,
  streakTitle: "Workout-day streak",
  best: (n: number) => `Best is ${plural(n, "day")}.`,
  keepGoing: (needed: number) => `${plural(needed, "more workout day", "more workout days")} this week keeps it going.`,
  weekDone: "This week's target is done.",
  ended: (n: number) => `Your streak ended at ${plural(n, "day")}. A workout starts a new one.`,
  none: "A workout starts your streak.",
  weekOf: (days: number, target: number) => `${days} of ${target} days this week`,
  thisWeek: "This week",
  workoutDays: "Workout days",
  stepsADay: (goal: number) => `Steps a day, last 7 days · goal ${nf.format(goal)}`,
  prs: "PRs",
  noPrs: "No lifts logged yet.",
} as const;

// ---------------------------------------------------------------- squad on Workouts (feature 023)

export const PULSE_COPY = {
  shareDone: "Today's share done",
  prompt: "Let your squad see when you're training?",
  promptHint: "For 45 minutes after you tick a set or add an activity. You can change it in Settings.",
  turnOn: "Turn on",
  notNow: "Not now",
  squad: "Your squad today",
  show: "Show squad details",
  hide: "Hide squad details",
  setting: "Show squad when I'm training",
  settingHint: "Your squad sees \"training now\" for 45 minutes after you tick a set. Off: they only see that you trained today.",
} as const;

/** The "Today" section at the top of /squad. */
export const SQUAD_TODAY_COPY = {
  heading: "Today",
  you: "You",
  trained: "Trained",
  now: "Training now",
  notYet: "Not yet",
} as const;

const tonnes = (n: number) => nf.format(Math.round(n / 100) / 10);
/** Feature 045: "4.2" (tonnes, one decimal) for the squad goal card's big number. */
export const tonnesValue = tonnes;
export const trainedTodayLine = (trained: number, total: number) => (trained >= total ? "Whole squad trained today" : `${nf.format(trained)} of ${nf.format(total)} trained today`);
/** Never includes the viewer (the caller leaves them out). */
export function trainingNowLine(names: readonly string[]): string | null {
  const [a, b] = names;
  if (!a) return null;
  if (names.length === 1) return `${a} is training now`;
  if (names.length === 2) return `${a} and ${b} are training now`;
  return `${a} +${names.length - 1} are training now`;
}
/**
 * The squad strip folded to one line on the Workouts screen: "Amit is training now · #2 this week · Raid 61%".
 * Live training leads, else "2 of 3 trained today"; the league and raid parts appear only when there is one.
 */
export function stripSummaryLine(o: { trained: number; total: number; nowNames: readonly string[]; rank: number | null; raidPct: number | null }): string {
  return [
    trainingNowLine(o.nowNames) ?? (o.total > 1 ? trainedTodayLine(o.trained, o.total) : null),
    o.rank !== null ? `#${nf.format(o.rank)} this week` : null,
    o.raidPct !== null ? `Raid ${nf.format(o.raidPct)}%` : null,
  ]
    .filter(Boolean)
    .join(" · ");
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
  if (item.kind === "program_joined") return item.program ? `you joining the ${item.program.name}` : "you joining a program";
  if (item.kind === "program_milestone") return item.program?.days ? `your ${item.program.days} days in the ${item.program.name}` : "your program milestone";
  if (item.kind === "program_cleared") return item.program ? `you clearing the ${item.program.name}` : "you clearing a program";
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

/** A request that never reached the server (no signal, or the app was updated). */
export const OFFLINE_COPY = {
  sets: "No signal. Your sets are kept on this phone. Tap Save again when you're back online.",
  generic: "No connection. Try again when you're back online.",
} as const;

/** The app's error pages. */
export const ERROR_COPY = {
  title: "Couldn't load this",
  body: "Check your connection and try again. Sets you haven't saved are kept on this phone.",
  retry: "Try again",
  gym: "Go to Gym",
} as const;

/** Feature 031: a tick saves the set; the drawer's quiet status and the list's mark for sets kept on the phone. */
export const SYNC_COPY = {
  saving: "Saving…",
  saved: "Saved",
  unsent: "Not sent yet, kept on this phone",
  notSent: "Not sent",
  done: "Done",
} as const;

/** Feature 033: the big button that ticks the set in focus. */
export const TICK_COPY = {
  /** Feature 037: which set of how many, so it's clear the button logs this set and moves on. */
  button: (n: number, total: number) => (total > 1 ? `Log set ${n} of ${total}` : `Log set ${n}`),
  /** A done set was opened to change it: its edits save on their own, this goes back to the next set. */
  back: (n: number) => `Back to set ${n}`,
  finish: "Finish exercise",
  allDone: (total: number) => (total === 1 ? "Set logged" : `All ${total} sets logged`),
  logged: "Logged",
  upNext: "Up next",
  announce: (n: number) => `Set ${n} logged`,
  /** The tick box on the set being logged (feature 037): one tap logs it, like the footer button. */
  tickLabel: (n: number) => `Log set ${n}`,
} as const;

/** Feature 036: the rest timer that starts after a set is logged (on this phone only). */
export const REST_COPY = {
  label: "Rest",
  add: "+30s",
  addLabel: "Add 30 seconds of rest",
  skip: "Skip",
  skipLabel: "Skip rest",
  setting: "Rest timer",
  off: "Off",
  over: "Rest over",
  then: (n: number) => `then set ${n}`,
  /** Feature 045: under the Log button, while a rest timer is set. */
  note: (seconds: number) => `${restClock(seconds)} rest starts when you log`,
} as const;

/** Feature 045 (Workouts mockup): the day's card, the big resume button and the three stat tiles. */
export const TODAY_COPY = {
  title: (isToday: boolean) => (isToday ? "Today" : "This day"),
  count: (exercises: number, minutes: number) => `${exercises} ${exercises === 1 ? "exercise" : "exercises"} · ${minutes} min`,
  resume: (n: number, name: string) => `Log set ${n} · ${name}`,
  lastTime: (weightKg: number, reps: number) => `Last time ${kg(weightKg)} × ${nf.format(reps)}`,
  upNext: (weightKg: number, reps: number) => `Up next ${kg(weightKg)} × ${nf.format(reps)}`,
  time: "Time",
  sets: "Sets",
  burned: "Burned",
  draft: "Draft on this phone",
} as const;

/** One exercise's line on the Today card: where it stands. */
export function todayRowDetail(r: {
  kind: "strength" | "cardio";
  done: number;
  total: number;
  minutes: number | null;
  nextSet: number | null;
  last: { weightKg: number } | null;
  volumeKg: number | null;
  draft: boolean;
}): string {
  if (r.kind === "cardio") return r.minutes !== null ? `${nf.format(r.minutes)} min` : TODAY_COPY.draft;
  if (r.nextSet === null) return `${r.done} ${r.done === 1 ? "set" : "sets"}${r.volumeKg ? ` · ${kg(r.volumeKg)}` : ""}`;
  const last = r.last ? ` · last ${kg(r.last.weightKg)}` : "";
  if (r.done === 0) return `${r.total} ${r.total === 1 ? "set" : "sets"}${last}`;
  return `Now on set ${r.nextSet}${last}`;
}

/** Feature 045: the set logger's header and its Last time / Best tiles. */
export const LOGGER_COPY = {
  setOf: (n: number, total: number, group: string) => `Set ${n} of ${total} · ${group}`,
  lastTime: "Last time",
  best: "Best",
  weightLabel: (unit: string) => `Weight · ${unit}`,
  repsLabel: (perArm: boolean) => (perArm ? "Reps per arm" : "Reps"),
  sets: "Sets",
} as const;

/** Feature 036: the set logger's ••• menu. */
export const LOGGER_MENU_COPY = {
  open: "More options",
  title: "Options",
  removeSet: (n: number) => `Remove set ${n}`,
  removeDay: "Remove from this day",
  confirmDay: "Tap again to remove from this day",
} as const;

/** Feature 036: m:ss for the rest timer. */
export const restClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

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

// ---------------------------------------------------------------- Feature 027: squad programs
// Encouraging, plain wording only: never "missed", "failed" or "broken" (FR-011, SC-006).

export const PROGRAM_COPY = {
  join: "Join",
  joinTitle: "Join the program",
  joinConfirm: "I'm in",
  leave: "Leave program",
  leaveConfirm: "Leave",
  leaveTitle: "Leave the program?",
  leaveBody: "Your stickers stay. You can rejoin while joining is open.",
  changeGoal: "Change goal",
  saveGoal: "Save goal",
  goalTitle: "Your goal",
  goalPrivate: "Only you (and your AI coach) can see your goal.",
  goalLose: "Lose weight",
  goalProtein: "Hit protein",
  goalHabit: "Build the habit",
  proteinConfirm: "Confirm your daily protein target",
  useTargets: "Use the program's targets",
  howItWorks: "How it works",
  guidelines: "The plan",
  guidelinesNote: "Suggestions, not rules. Swap meals freely; only showing up counts.",
  whoIsIn: "Who's in",
  closed: "Joining closed · next time!",
  inOther: "You're in another program. Leave it to join this one.",
  calendar: "Your days",
  weeks: "Your weeks",
  finale: "Program finished",
  share: "Share",
  showWeight: "Show my weight change",
  viewProgram: "View program",
  programs: "Programs",
  newProgram: "New program",
  admin: "Squad programs",
  weighInNudge: "Log a weigh-in to see your trend",
  upcoming: "Upcoming",
} as const;

export const GOAL_LABEL = { lose: PROGRAM_COPY.goalLose, protein: PROGRAM_COPY.goalProtein, habit: PROGRAM_COPY.goalHabit } as const;

export const goalLabel = (g: { type: "lose"; kg: number } | { type: "protein" } | { type: "habit" }) =>
  g.type === "lose" ? `Lose ${kg(g.kg)}` : GOAL_LABEL[g.type];

/** "Log 2 meals and move (a session or your step goal)". */
export function checksLine(c: { meals?: { min: number }; moved?: true; protein?: true; steps?: { min: number } }): string {
  const parts: string[] = [];
  if (c.meals) parts.push(`log ${plural(c.meals.min, "meal")}`);
  if (c.moved) parts.push("move (a session or your step goal)");
  if (c.protein) parts.push("hit your protein target");
  if (c.steps) parts.push(`walk ${plural(c.steps.min, "step")}`);
  const s = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : (parts[0] ?? "");
  return `A day counts when you ${s}.`;
}

export const clearLine = (target: number, days: number) => `Count ${target} of ${days} days to clear it.`;
export const programStartLine = (name: string, startDate: string) => `${name} · starts ${shortDate(startDate)}`;
export const programLengthLine = (lengthDays: number, joined: number) => `${plural(lengthDays, "day")} · ${nf.format(joined)} in`;
export const joinedStartsLine = (startDate: string, today: string) => {
  const n = Math.max(0, Math.round((Date.parse(startDate) - Date.parse(today)) / 86_400_000));
  return n === 0 ? "You're in · starts today" : n === 1 ? "You're in · starts tomorrow" : `You're in · starts in ${n} days`;
};
export const joinTargetLine = (target: number, windowDays: number, lengthDays: number) =>
  windowDays < lengthDays ? `Join now: ${target} of ${windowDays} days to clear` : `${target} of ${windowDays} days to clear`;
export const joinUntilLine = (date: string) => `Join by ${shortDate(date)}`;

/** "Day 12 of 30 · 9 days counted · 11 to clear" (or "Cleared!" once done). */
export function progressLine(day: number | null, lengthDays: number, counted: number, target: number): string {
  const head = day !== null ? `Day ${day} of ${lengthDays} · ` : "";
  const left = target - counted;
  return `${head}${plural(counted, "day")} counted · ${left > 0 ? `${nf.format(left)} to clear` : "cleared"}`;
}
export const squadLine = (day: number | null, lengthDays: number, joined: number, showedUp: number) =>
  `${day !== null ? `Day ${day} of ${lengthDays} · ` : ""}${nf.format(joined)} in · ${nf.format(showedUp)} showed up today`;

/** What's left today, in plain words. */
export function todayOpenLine(open: readonly string[], mealsNeeded: number): string {
  const meal = mealsNeeded === 1 ? "one more meal" : mealsNeeded > 1 ? `${nf.format(mealsNeeded)} more meals` : null;
  const parts: string[] = [];
  if (open.includes("meals") && meal) parts.push(meal);
  if (open.includes("moved")) parts.push("a session or your step goal");
  if (open.includes("protein")) parts.push("your protein target");
  if (open.includes("steps")) parts.push("your steps");
  if (parts.length === 0) return "Today counts ✓";
  const s = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]!;
  return `${s[0]!.toUpperCase()}${s.slice(1)} and today counts`;
}
export const todayCountsLine = (day: number) => `Day ${day} counts`;
/** Today's line on the card and page: counted ("Welcome back" after a gap) or what's still open. */
export const programTodayLine = (t: { counts: boolean; afterGap: boolean; day: number; open: readonly string[]; mealsNeeded: number }) =>
  t.counts ? (t.afterGap ? welcomeBackLine(t.day) : todayCountsLine(t.day)) : todayOpenLine(t.open, t.mealsNeeded);
export const myGoalLine = (g: Parameters<typeof goalLabel>[0]) => `${PROGRAM_COPY.goalTitle}: ${goalLabel(g)} · only you see this`;
/** Gym save toast: "Day 9 counts", after the league line when both apply. */
export const programToast = (day: number, before: string | null) => (before ? `${before} · Day ${day} counts` : `Day ${day} counts`);
export const welcomeBackLine = (day: number) => `Welcome back, Day ${day} counts`;
/** `lastEditDay` = end + 2: the last day a late log for the final days can still count. */
export const settleLine = (lastEditDay: string) => `Finished · late logs count until ${shortDate(lastEditDay)}`;
export const pulseProgramLine = (p: { name: string; status: string; startDate: string; joined: boolean; day: number | null; lengthDays: number; countedDays: number; target: number; todayCounted: boolean; open: readonly string[]; mealsNeeded: number }) => {
  if (!p.joined) return p.status === "upcoming" ? `${p.name} starts ${shortDate(p.startDate)} · Join` : `${p.name} is on · join now`;
  if (p.status === "upcoming") return `${p.name} starts ${shortDate(p.startDate)}`;
  const head = p.day !== null ? `Day ${p.day} of ${p.lengthDays}` : p.name;
  if (p.status === "settling") return `${p.name} · ${plural(p.countedDays, "day")} counted`;
  return `${head} · ${p.todayCounted ? "today counts ✓" : todayOpenLine(p.open, p.mealsNeeded).toLowerCase()}`;
};

export const weekLine = (w: { week: number; counted: number; days: number }) => `Week ${w.week}: ${nf.format(w.counted)} of ${plural(w.days, "day")} counted`;
export const liftsImprovedLine = (n: number) => (n > 0 ? `${plural(n, "lift")} improved` : null);
export const proteinDaysLine = (n: number | null) => (n === null ? null : `${plural(n, "protein day")}`);
export const weightChangeLine = (n: number | null) => (n === null ? null : `${n > 0 ? "+" : n < 0 ? "−" : "±"}${kg(Math.abs(n))} (7-day average)`);
export const goalProgressLine = (changeKg: number | null, goalKg: number) =>
  changeKg === null ? `Goal: lose ${kg(goalKg)}` : `${changeKg <= 0 ? "−" : "+"}${nf.format(Math.abs(changeKg))} of ${kg(goalKg)}`;
export const HINT_COPY = {
  quick_loss: "Down more than a kilo this week. That's quick; a bit more food may help you keep strength.",
  recovery: "Lifts have dipped for two weeks. An easier day or more sleep may help.",
} as const;

export const programMomentLine = (kind: string, name: string, days: number | null) =>
  kind === "program_joined" ? `joined the ${name}` : kind === "program_cleared" ? `cleared the ${name}` : `hit ${plural(days ?? 0, "day")} in the ${name}`;
export const profileProgramLine = (name: string, counted: number) => `In the ${name} · ${plural(counted, "day")}`;
export const programsClearedLabel = (n: number) => `Program Cleared ×${nf.format(n)}`;
export function finaleLine(counted: number, cleared: boolean): string {
  if (cleared) return `Cleared with ${plural(counted, "day")}. Strong work.`;
  if (counted === 0) return "This one's done. The next program is a fresh start.";
  return `You showed up ${plural(counted, "day")}. That's ${nf.format(counted)} more than zero.`;
}
export const startsLine = (startDate: string) => `Starts ${shortDate(startDate)}`;
export const weekFocusLine = (week: number, focus: string) => `Week ${week}: ${focus}`;
export const suggestedTargetsLine = (kcal: number, protein: number) => `Suggested: ${nf.format(kcal)} kcal · ${nf.format(protein)} g protein a day`;
/** A row in "Who's in": counted days only (constitution VI 2.11.0), never ranked. */
export const memberProgramLine = (counted: number, cleared: boolean, todayCounted: boolean) =>
  `${cleared ? "Cleared" : plural(counted, "day")}${todayCounted ? " · today ✓" : ""}`;
export const FINALE_COPY = {
  cleared: "PROGRAM CLEARED",
  finished: "PROGRAM FINISHED",
  countedOf: (days: number) => `of ${days} days counted`,
  weightNote: "7-day average change",
} as const;
export const STICKER_LABEL = { d7: "7 days", d14: "14 days", cleared: "Cleared" } as const;
export const checkLabel = { meals: "Meals", moved: "Moved", protein: "Protein", steps: "Steps" } as const;

// ---------------------------------------------------------------- equipment (feature 029)

export const EQUIPMENT_COPY = {
  dumbbell: { header: "kg per dumbbell", tip: "Type the number written on the dumbbell. We count both arms for you." },
  barbell: { header: "kg total (bar + plates)", tip: "Type the bar plus all the plates. An EZ bar counts as a barbell." },
  cable: { header: "kg on stack", tip: "Type the pin number on the stack." },
  machine: { header: "kg on stack / plates", tip: "Type the stack pin, or the plates you loaded." },
  bodyweight: { header: "added kg", tip: "Type only the extra weight. Use 0 for none." },
  oneArm: "One arm",
  bothArms: "Both arms",
} as const;


/** Feature 034: the short unit beside the weight of the set in focus; the chip's info tip has the full sentence. */
export const EQUIPMENT_UNIT = {
  dumbbell: "kg each",
  barbell: "kg total",
  cable: "kg stack",
  machine: "kg",
  bodyweight: "kg added",
} as const;

export const PAST_COPY = {
  title: (name: string) => `Your past ${name}:`,
  ask: "Was that…",
  perDumbbell: "Per dumbbell",
  bothDumbbells: "Both dumbbells together",
  barbell: "Barbell / machine",
  cable: "Cable / machine",
  skip: "Skip",
};

// ---------------------------------------------------------------- fasting tracker (personal only)

export const FASTING_COPY = {
  heading: "Fasting",
  setting: "Fasting tracker",
  settingHint: "A timer on the Food tab. It starts and stops itself from your meal logs. Only you see it.",
  safety: "Check with a doctor first if you have diabetes, are pregnant or breastfeeding, take medication with food, or have had an eating disorder.",
  plan: "Plan",
  planHint: "Fasting hours : eating-window hours.",
  daily: "Daily",
  dailyHint: "One fast a day, as long as you choose. It counts for the day you started, even if it ends the next day.",
  dailyHours: "Fasting hours",
  dailyShorter: "One hour shorter",
  dailyLonger: "One hour longer",
  opensAt: "Eating window usually opens at",
  opensAtHint: "Optional. Leave blank to open it when the fasting hours are up.",
  squad: "Show squad I'm fasting today",
  squadHint: "Adds a small \"fasting\" mark to your avatar on the Squad page once you reach your plan. Never hours or streaks.",
  save: "Save fasting settings",
  windowOpen: "window open",
  timeToEat: "time to eat",
  startTime: "Start time?",
  lastMealAt: "Last meal at",
  setStart: "Set",
  sheetTitle: "Fast",
  startedAt: "Started at",
  saveStart: "Save start time",
  endNow: "End fast now",
  startNow: "Start fast now",
  ignored: "Water, black coffee, plain tea and anything under 10 kcal don't end a fast.",
  settingsLink: "Fasting settings",
  marker: "fasting",
  markerLabel: "Fasting today",
  lowIntake: "You've eaten under half your target 3 days running. Eat to your target today; skip the extra fasting.",
} as const;

/** Plan chip and sheet label: "16:8", "Daily", or with the hours known "Daily · 18h". */
export function fastingPlanLabel(plan: string, fastHours?: number): string {
  if (plan !== "daily") return plan;
  return fastHours === undefined ? FASTING_COPY.daily : `${FASTING_COPY.daily} · ${fastHours}h`;
}

/** "14h 20m" (fasted time; minutes only under an hour). */
export function fastDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h === 0 ? `${m}m` : `${h}h ${String(m).padStart(2, "0")}m`;
}

/** "Window's open. Aim for about 40–50 g protein in your first meal." */
export const proteinTipLine = (lo: number, hi: number) => `Window's open. Aim for about ${lo}–${hi} g protein in your first meal.`;

/** Monday recap line. */
export const fastingRecapLine = (hit: number) => `Last week: fasting window hit ${hit}/7 days.`;
/** Sheet line. */
export const fastingLast7Line = (hit: number) => `Window hit ${hit} of the last 7 days.`;

// ---------------------------------------------------------------- Feature 038: SquadFit Wrapped 2026

export const WRAPPED_COPY = {
  close: "Close Wrapped",
  back: "Previous card",
  next: "Next card",
  errorTitle: "Couldn't load Wrapped",
  errorBody: "Check your connection and try again.",
  /** Next to the logo on every card. */
  header: "Wrapped 2026",
  pageTitle: "SquadFit Wrapped 2026",
  coverTitle: "Your squad's 2026, replayed.",
  coverInsideLabel: "Inside",
  coverInside: "Ghost race · Roast mode (if you dare)",
  coverHint: "Tap to start",
  /** The /squad card title and the Workouts strip line. */
  ready: "Your 2026 Wrapped is here",
  readySub: "Your squad's year as a ghost race. Open until Jan 31.",
  open: "Open",
  replay: "Replay your 2026 Wrapped",
} as const;

/** "Dec 7". */
const monthDay = (d: string) =>
  new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/** Story progress, for screen readers. */
export const wrappedProgress = (card: number, total: number) => `Card ${card} of ${total}`;

/** Cover: "6 weeks of SquadFit, Nov 16 to Dec 27." */
export const wrappedWeeksLine = (weeks: number, start: string, end: string) =>
  `${plural(weeks, "week")} of SquadFit, ${monthDay(start)} to ${monthDay(end)}.`;

// Ghost race. Names are display names, and "You" (with matching verbs) for the viewer (FR-015, FR-016).

export const RACE_COPY = {
  title: "Ghost race",
  finalTitle: "Ghost race · Final",
  subtitle: "Workout days, week by week",
  ringLegend: "Dashed ring = where they were last week",
  you: "You",
  pause: "Pause the race",
  play: "Play the race",
  replay: "Replay the race",
  scrubber: "Week",
  standings: "Final standings",
  yourRace: "Your race",
  tied: "Tied",
  placeChart: "Your place each week",
  whoLed: "Who led each week",
  comeback: "Comeback of the race",
  noRuns: "Your Wrapped starts with your first workout",
  roastHint: "Tap for Roast mode",
} as const;

/** "1st", "2nd", "3rd", "11th", "22nd". */
export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}

/** "Dec 7–13", or "Nov 30–Dec 6" across months. */
function weekSpan(week: WrappedWeek): string {
  const end = week.start.slice(0, 7) === week.end.slice(0, 7) ? String(Number(week.end.slice(8))) : monthDay(week.end);
  return `${monthDay(week.start)}–${end}`;
}

export const weekChipLine = (index: number, week: WrappedWeek) => `Week ${index + 1} · ${weekSpan(week)}`;

/** "2nd of 5", or "tied 3rd" when the place is shared. */
export const placeLine = (place: number, of: number, tied: boolean) => (tied ? `tied ${ordinal(place)}` : `${ordinal(place)} of ${of}`);

export const workoutDays = (n: number) => plural(n, "workout day");

/** The unit under a big number: "workout day(s)". */
export const workoutDaysUnit = (n: number) => (n === 1 ? "workout day" : "workout days");

/** Beside a big place: "of 5", or "of 5, tied". */
export const outOfLine = (of: number, tied: boolean) => `of ${of}${tied ? ", tied" : ""}`;

type NameOf = (userId: string) => string;

/** "You", "Swathi". */
const person = (id: string, name: NameOf, viewerId: string, lower = false) => (id === viewerId ? (lower ? "you" : "You") : name(id));

/** The viewer first, so a list reads "You and Swathi". */
const viewerFirst = (ids: readonly string[], viewerId: string) => [...ids].sort((a, b) => Number(b === viewerId) - Number(a === viewerId));

/** "You and Swathi", "A, B and 3 others". */
function leadList(ids: readonly string[], name: NameOf, viewerId: string): string {
  const [first, second, ...rest] = viewerFirst(ids, viewerId).map((id) => person(id, name, viewerId));
  if (first === undefined) return "";
  if (second === undefined) return first;
  return rest.length === 0 ? `${first} and ${second}` : `${first}, ${second} and ${plural(rest.length, "other")}`;
}

/** "you, Nikhil and Meera". */
function nameList(ids: readonly string[], name: NameOf, viewerId: string): string {
  const names = viewerFirst(ids, viewerId).map((id) => person(id, name, viewerId, true));
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");
}

/** One caption per race week. `youTied` says whether the viewer's final place is shared. */
export function raceCaptionLine(caption: RaceCaption, name: NameOf, viewerId: string, youTied = false): string {
  const sole = "who" in caption ? caption.who[0] : undefined;
  const mine = sole === viewerId;
  const who = sole === undefined ? "" : person(sole, name, viewerId);
  switch (caption.kind) {
    case "start":
      return `${who} ${mine ? "fly" : "flies"} off the line with ${plural(caption.days, "day")}.`;
    case "startTie":
      return `${leadList(caption.who, name, viewerId)} share the lead after week 1.`;
    case "final": {
      const winner = `${who} wins with ${plural(caption.days, "day")}.`;
      if (!caption.you) return winner;
      return `${winner} You finish ${youTied ? "tied " : ""}${ordinal(caption.you.place)}, ${caption.you.behind} behind.`;
    }
    case "finalYou":
      return `You win with ${plural(caption.days, "day")}, ${caption.ahead} ahead of ${person(caption.second, name, viewerId)}.`;
    case "finalTie":
      return `${leadList(caption.who, name, viewerId)} share the win with ${plural(caption.days, "day")}.`;
    case "leadChange":
      return `${who} ${mine ? "take" : "takes"} the lead in week ${caption.week}${
        caption.neverBack ? ` and never ${mine ? "give" : "gives"} it back` : ""
      }.`;
    case "holds": {
      const behind = caption.pack ? "the pack" : caption.tiedBehind.length > 0 ? nameList(caption.tiedBehind, name, viewerId) : null;
      return `${who} ${mine ? "hold" : "holds"} on${behind ? `, with ${behind} tied right behind` : ""}.`;
    }
    case "bestWeek":
      return `${mine ? "Your" : `${who}'s`} best week yet: ${plural(caption.days, "day")}.`;
    case "shared":
      return `${leadList(caption.who, name, viewerId)} share the lead.`;
  }
}

/** "3 days behind Swathi", "You won by 2 days", "Tied for the win". */
export function raceGapLine(gap: RaceGap, name: NameOf): string {
  if (gap.kind === "tiedWin") return "Tied for the win";
  if (gap.kind === "wonBy") return `You won by ${plural(gap.days, "day")}`;
  const behind = gap.others > 0 ? `${gap.ids.length + gap.others} others` : gap.ids.map(name).join(" and ");
  return `${plural(gap.days, "day")} behind ${behind}`;
}

/** "Meera: last in week 1, tied 3rd at the end". */
export const comebackLine = (who: string, from: number, runners: number, to: number, tied: boolean) =>
  `${who}: ${from === runners ? "last" : ordinal(from)} in week 1, ${tied ? "tied " : ""}${ordinal(to)} at the end`;

export const hiddenRaceLine = (days: number) =>
  `You're hidden from the squad board, so you're not in the race. You trained ${plural(days, "day")}.`;

/** Fewer than two runners: your own totals. */
export const soloRaceLine = (weeks: number) => `in ${plural(weeks, "week")}`;

// Roasts: about the viewer's own habits only. Nothing about body, weight, appearance, food, calories, steps, health or
// other members (FR-023). New roasts are a new id, rule and wording: no free text.

// ---------------------------------------------------------------- Feature 046: more Wrapped cards

export const TOGETHER_COPY = {
  eyebrow: "Together",
  daysUnit: "workout days as a squad",
  busiestWeek: "Busiest week",
  busiestMonth: "Busiest month",
  biggestRaid: "Biggest raid",
  cleared: "Cleared",
  notCleared: "Not cleared",
} as const;
/** "5 of you trained, Nov 16 to Dec 27." */
export const togetherLine = (runners: number, start: string, end: string) => `${nf.format(runners)} of you trained, ${monthDay(start)} to ${monthDay(end)}.`;
/** "Week 4 · Dec 7–13". */
export const busiestWeekLine = (index: number, week: WrappedWeek) => weekChipLine(index, week);
/** "December". */
export const wrappedMonthName = (month: string) =>
  new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));
/** "48.2 t of 40 t". The squad's counted raid total, as the raid card shows it. */
export const raidOfYearLine = (totalKg: number, targetKg: number) => `${tonnes(totalKg)} t of ${tonnes(targetKg)} t`;

export const RIVALRY_COPY = {
  eyebrow: "Closest rivalry",
  title: "Neck and neck",
} as const;
/** "1 day apart at the finish", "Level at the finish". */
export const rivalryGapLine = (gap: number) => (gap === 0 ? "Level at the finish" : `${plural(gap, "workout day")} apart at the finish`);
/** "The lead between them changed 3 times", or the steadier line. */
export const rivalrySwapsLine = (swaps: number, aheadName: string) =>
  swaps === 0 ? `${aheadName} stayed in front all season` : `The lead between them changed ${swaps === 1 ? "once" : `${nf.format(swaps)} times`}`;

export const ROLES_COPY = {
  eyebrow: "Squad roles",
  title: "Everyone gets a crown",
  you: "You",
} as const;
/** Role titles, in plain words. */
export const ROLE_TITLE: Record<SquadRoleId, string> = {
  anchor: "The Anchor",
  climber: "The Climber",
  improver: "The Improver",
  "pr-hunter": "PR Hunter",
  workhorse: "The Workhorse",
  "front-runner": "Front Runner",
  comeback: "The Comeback",
  regular: "The Regular",
};
/** The figure behind a role, e.g. "28-day streak", "+18% est. max on Bench Press". */
export function roleFactLine(role: SquadRoleId, value: number, lift: string | null): string {
  switch (role) {
    case "anchor":
      return `Longest streak: ${plural(value, "day")}`;
    case "climber":
      return `+${nf.format(value)}% estimated max on ${lift ?? "a lift"}`;
    case "improver":
      return `${plural(value, "session")} beat the last one`;
    case "pr-hunter":
      return `${plural(value, "PR day")}`;
    case "front-runner":
      return `Led the race ${plural(value, "week")}`;
    case "comeback":
      return `Climbed ${plural(value, "place")} since week 1`;
    case "workhorse":
    case "regular":
      return workoutDays(value);
  }
}

export const LOGBOOK_COPY = {
  eyebrow: "The logbook",
  unit: "exercises and activities logged",
  you: "You",
  favourite: "Squad favourite",
} as const;
/** "That's one every 2 h 11 min, day and night." Spread over the whole period, so it says nothing about anyone alone. */
export function logbookPaceLine(total: number, start: string, end: string): string | null {
  if (total < 2) return null;
  const minutes = Math.round(((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 60_000 + 24 * 60) / total);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const every = h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
  return `That's one every ${every}, day and night.`;
}
/** "131 logged". Never ranked or compared: the wall shows the rest. */
export const loggedLine = (n: number) => `${nf.format(n)} logged`;
/** "Signature: Bench Press ×31". */
export const signatureLine = (name: string, count: number) => `Signature: ${name} ×${nf.format(count)}`;
/** "Barbell Squat · logged 88 times". */
export const favouriteLine = (name: string, count: number) => `${name} · logged ${count === 1 ? "once" : `${nf.format(count)} times`}`;
/** Shown when one square stands for more than one entry. */
export const squareKeyLine = (per: number) => `1 square = ${nf.format(per)} logged`;

export const CHAPTER_COPY = {
  eyebrow: "Your chapter",
  private: "Only you see this card",
  prsUnit: "PR days",
  improved: "Sessions that beat the last one",
  biggestLift: "Heaviest set",
  muscles: "What you trained most",
  front: "Front",
  back: "Back",
} as const;
/** "Quads · 42 sets". */
export const muscleLine = (label: string, score: number) => `${label} · ${plural(Math.round(score), "set")}`;

export const NEXT_RAID_COPY = {
  eyebrow: "Next up",
  live: "Live now",
  scheduled: "Starts soon",
  open: "See the raid",
  planTitle: "No raid planned yet",
  planBody: "Start 2027 with a squad goal.",
  plan: "Plan a January raid",
} as const;
/** "Jan 5 to Jan 11 · target 40 t", in the phone's own time zone. `endsAt` is exclusive, so the last day is the day before. */
export function nextRaidLine(startsAt: string, endsAt: string, targetKg: number): string {
  const day = (iso: string) => new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(iso));
  const last = new Date(Date.parse(endsAt) - 1);
  return `${day(startsAt)} to ${day(last.toISOString())} · target ${tonnes(targetKg)} t`;
}

export const ROAST_COPY = {
  /** The little speech bubble on the opt-in card (decorative). */
  bubble: "ha.",
  optInTitle: "Want your year roasted?",
  optInBody: "Roast mode pokes fun at your habits: skipped days, lonely leg days, sets you never ticked.",
  promises: ["Never about your body, weight or food", "Only you see it, unless you share a card", "Turn it off any time"],
  roastMe: "Roast me",
  skip: "Skip to my share card",
  share: "Share this roast",
  next: "Next roast",
  wrapUp: "Wrap it up",
  turnOff: "Turn off roasts",
  turnOn: "Turn roasts on",
  nothing: "We looked hard. Nothing to roast. Annoyingly consistent.",
} as const;

export const roastProgress = (n: number, total: number) => `Roast ${n} of ${total}`;

const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "23:48" → "11:48 PM". */
export function roastTime(time: string): string {
  const [hours, minutes] = time.split(":").map(Number);
  return `${hours! % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours! < 12 ? "AM" : "PM"}`;
}

/** An exercise name inside a sentence: "Bench Press" → "bench press", while "RDL" keeps its capitals. */
const inSentence = (name: string) =>
  name
    .split(" ")
    .map((word) => (word.length > 1 && word === word.toUpperCase() ? word : word.toLowerCase()))
    .join(" ");
const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export interface RoastText {
  big: string;
  unit: string;
  sub: string | null;
  line: string;
  basedOn: string;
  /** The share image's wording: the big number's unit and a line in the member's own voice. */
  share: { unit: string; line: string };
}

export function roastText(roast: WrappedRoast, period: { start: string; end: string }): RoastText {
  const span = `${monthDay(period.start)} to ${monthDay(period.end)}`;
  const basedOn = (what: string) => `Based on: ${what}, ${span}.`;
  switch (roast.id) {
    case "leg-day": {
      const unit = roast.legDays === 1 ? "leg day" : "leg days";
      return {
        big: String(roast.legDays),
        unit: `${unit} in ${plural(roast.weeks, "week")}`,
        sub: `vs ${roast.chestBackDays} chest and back days`,
        line: "Your legs have filed a missing person report.",
        basedOn: basedOn("days with a ticked leg set, and days with a ticked chest or back set"),
        share: { unit, line: "My legs have filed a missing person report." },
      };
    }
    case "missing-weekday": {
      const day = WEEKDAY_NAMES[roast.weekday]!;
      return {
        big: "0",
        unit: `${day} workouts`,
        sub: roast.top.map((t) => `${WEEKDAY_NAMES[t.weekday]}: ${t.days}`).join(" · "),
        line: `${day} is a myth you have only heard about.`,
        basedOn: basedOn("your workout days by weekday"),
        share: { unit: `${day} workouts`, line: `${day} is a myth I have only heard about.` },
      };
    }
    case "unticked": {
      const unit = roast.sets === 1 ? "set left unticked" : "sets left unticked";
      return {
        big: String(roast.sets),
        unit,
        sub: `across ${plural(roast.days, "workout")}`,
        line: "They're still at the gym, waiting for you to come back.",
        basedOn: basedOn("saved sets you never ticked, on days you can no longer edit"),
        share: { unit, line: "They're still at the gym, waiting for me to come back." },
      };
    }
    case "one-love": {
      const name = inSentence(roast.name);
      return {
        big: `${roast.days} of ${roast.gymDays}`,
        unit: `gym days had ${name}`,
        sub: roast.next ? `next: ${inSentence(roast.next.name)}, ${roast.next.days}` : null,
        line: `${capitalised(name)} would like some space.`,
        basedOn: basedOn("gym days with a ticked set"),
        share: { unit: `gym days had ${name}`, line: `${capitalised(name)} would like some space.` },
      };
    }
    case "night-owl":
      return {
        big: roastTime(roast.time),
        unit: "your latest set",
        sub: null,
        line: "The gym lights were off. You were not.",
        basedOn: basedOn("ticked sets with a saved time"),
        share: { unit: "my latest set", line: "The gym lights were off. I was not." },
      };
    case "ghost-week": {
      const unit = `workouts, week of ${monthDay(roast.weekStart)}`;
      return {
        big: "0",
        unit,
        sub: null,
        line: "Witness protection, or just December?",
        basedOn: basedOn("your workout days, week by week"),
        share: { unit, line: "Witness protection, or just December?" },
      };
    }
  }
}

// Share card and image (FR-040, FR-041): only the member's own figures.

export const WRAPPED_SHARE_COPY = {
  title: "Share your Wrapped",
  preview: "Share image preview",
  show: "Show",
  chipPlace: "Race place",
  chipDays: "Workout days",
  chipRoast: "A roast",
  share: "Share to Stories",
  failed: "Couldn't share. The image was saved instead.",
  imageError: "Couldn't make the image.",
  /** At the top of the image. */
  imageTitle: "MY 2026 · SQUADFIT WRAPPED",
} as const;

/** "of 5 in my squad" (under the big place on the image). */
export const squadPlaceLine = (of: number) => `of ${of} in my squad`;

/** "6 weeks · 4 lead changes". */
export const weeksLeadLine = (weeks: number, leadChanges: number) => `${plural(weeks, "week")} · ${plural(leadChanges, "lead change")}`;

// ---------------------------------------------------------------- class workouts (feature 041)

export const CLASS_NAME: Record<ClassType, string> = {
  aerobics: "Aerobics",
  zumba: "Zumba",
  power_yoga: "Power yoga",
  crossfit: "CrossFit",
  other: "Other class",
};
export const INTENSITY_LABEL: Record<Intensity, string> = { easy: "Easy", moderate: "Moderate", hard: "Hard" };
export const FOCUS_LABEL: Record<Focus, string> = { upper: "Upper", lower: "Lower", core: "Core", full: "Full body" };

export const CLASS_COPY = {
  addClass: "Add a class",
  otherClass: "Other class",
  intensity: "How hard did it feel?",
  focus: "What did it work?",
  classType: "Class type",
  notAClass: "Not a class",
  classHint: "Classes work out calories from your body weight and how hard it felt.",
  taken: (name: string) => `You already have ${name}. Make it a class in My workouts.`,
} as const;

/** "Hard · Lower, Core"; "Moderate" with no focus. */
export const classSummaryLine = (intensity: Intensity | undefined, focus: readonly Focus[] | undefined) =>
  [intensity ? INTENSITY_LABEL[intensity] : null, focus?.length ? focus.map((f) => FOCUS_LABEL[f]).join(", ") : null]
    .filter(Boolean)
    .join(" · ") || "Tap to add how hard it felt";

/** "90 of 150 intensity minutes this week". Hard minutes count twice. */
export const intensityWeekLine = (m: number, goal: number) => `${nf.format(m)} of ${nf.format(goal)} intensity minutes this week`;
export const INTENSITY_WEEK_TIP = "Moderate minutes count once and hard minutes count twice. 150 a week is the WHO's guide.";

export const VOICE_COPY = {
  open: "Log by voice",
  title: "Say it",
  hint: "Try “45 minutes of Zumba, hard, legs”.",
  talk: "Tap to talk",
  listening: "Listening… tap to stop",
  typeLabel: "What did you do?",
  typeHint: "Type it, or use your keyboard’s mic.",
  micOff: "The mic is off for this site. You can type instead.",
  noSpeech: "Didn’t hear anything. Try again, or type it.",
  activity: "Activity",
  pickActivity: "Pick an activity",
  minutes: "Minutes",
  adds: (name: string) => `Adds ${name} to your activities.`,
  dayLocked: "That day can’t be changed any more, so this goes on today.",
  readBack: "Read back what I log",
  save: "Save",
} as const;

/** What the read-back says after a save: "Zumba, 45 minutes, hard. Saved." */
export const voiceSavedLine = (name: string, mins: number, intensity: Intensity | null) =>
  `${name}, ${mins} minutes${intensity ? `, ${INTENSITY_LABEL[intensity].toLowerCase()}` : ""}. Saved.`;

// ---------------------------------------------------------------- lab results (feature 044)

/** Lab values keep every stored decimal (0.94 must never read 0.9). */
const labNf = new Intl.NumberFormat("en", { maximumFractionDigits: 3 });
export const labValue = (n: number) => labNf.format(n);
/** "−12 since Aug 19" (with the year when it differs from the latest reading's); neutral on purpose: up is neither good nor bad. */
export function labChange(change: number, previousDate: string, latestDate: string): string {
  const sameYear = previousDate.slice(0, 4) === latestDate.slice(0, 4);
  const day = sameYear ? new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${previousDate}T00:00:00Z`)) : shortDate(previousDate);
  return change === 0 ? `Same as ${day}` : `${change > 0 ? "+" : "−"}${labValue(Math.abs(change))} since ${day}`;
}
export const labTests = (n: number, firstDate: string) => (n === 1 ? "1 test saved" : `${nf.format(n)} tests since ${shortDate(firstDate)}`);

export const LAB_COPY = {
  title: "Lab results",
  private: "Only you can see this",
  latest: "Latest test",
  from: (date: string) => `From ${shortDate(date)}`,
  oneTest: "After your next test, each result will show how it changed.",
  tcHdl: "Total cholesterol ÷ HDL",
  tgHdl: "Triglycerides ÷ HDL",
  normal: "Normal:",
  ranges: "Normal ranges here are a general guide for adults. Labs differ, so go by the range printed on your own report, and ask your doctor about anything outside it.",
  add: "To add or correct a test, give the report to your connected AI.",
  connect: "Connect your AI",
  emptyTitle: "No lab results yet",
  empty: "Give a blood test report to your connected AI and ask it to save the results to SquadFit. They will show up here.",
} as const;

export const LAB_SECTIONS = {
  lipids: "Cholesterol and fats",
  sugar: "Blood sugar",
  kidneys: "Kidneys and uric acid",
  liver: "Liver",
  thyroid: "Thyroid",
  other: "Vitamins, iron and more",
} as const;
export type LabSection = keyof typeof LAB_SECTIONS;

/** Every marker needs a section: a new catalogue key fails the typecheck until it has one. */
export const LAB_SECTION_OF: Record<BiomarkerKey, LabSection> = {
  total_cholesterol: "lipids",
  ldl: "lipids",
  hdl: "lipids",
  non_hdl: "lipids",
  triglycerides: "lipids",
  hba1c: "sugar",
  fasting_glucose: "sugar",
  fasting_insulin: "sugar",
  creatinine: "kidneys",
  blood_urea: "kidneys",
  uric_acid: "kidneys",
  alt_sgpt: "liver",
  ast_sgot: "liver",
  tsh: "thyroid",
  t4_total: "thyroid",
  free_t3: "thyroid",
  free_t4: "thyroid",
  hs_crp: "other",
  vitamin_d: "other",
  vitamin_b12: "other",
  ferritin: "other",
  total_testosterone: "other",
};

/** One plain sentence per marker for someone who has never read a lab report: what it is, never a verdict on the value. */
export const LAB_NOTE: Record<BiomarkerKey | "tcHdl" | "tgHdl", string> = {
  total_cholesterol: "All the cholesterol in your blood added together.",
  ldl: "Often called “bad” cholesterol. Too much can build up in your arteries.",
  hdl: "Often called “good” cholesterol. It helps carry extra cholesterol away.",
  non_hdl: "All your cholesterol except the “good” HDL.",
  triglycerides: "Fat in your blood that your body uses for energy.",
  tcHdl: "All your cholesterol compared with the “good” kind.",
  tgHdl: "Fat in your blood compared with “good” cholesterol.",
  hba1c: "Your average blood sugar over the past 2 to 3 months.",
  fasting_glucose: "Your blood sugar after a night without food.",
  fasting_insulin: "The hormone that moves sugar out of your blood, measured before you eat.",
  creatinine: "Waste from your muscles that your kidneys clear. More muscle can raise it.",
  blood_urea: "Waste from the protein you eat, cleared by your kidneys.",
  uric_acid: "Waste from some foods and old cells. Too much can lead to gout.",
  alt_sgpt: "Shows how your liver is doing. Hard lifting can raise it for a few days.",
  ast_sgot: "Found in your liver and muscles. Hard lifting can raise it for a few days.",
  tsh: "The signal that tells your thyroid how much hormone to make.",
  t4_total: "The main thyroid hormone. It helps set how fast your body uses energy.",
  free_t3: "The active thyroid hormone, ready for your body to use.",
  free_t4: "The part of thyroid hormone T4 that your body can use right away.",
  hs_crp: "A sign of inflammation. A cold or hard training can raise it.",
  vitamin_d: "Keeps bones and muscles strong. Your skin makes it from sunlight.",
  vitamin_b12: "Helps make red blood cells and keeps your nerves healthy.",
  ferritin: "How much iron your body has stored.",
  total_testosterone: "A hormone that supports muscle, bone and energy.",
};

/**
 * Usual adult ranges in the marker's stored unit, shown next to the value and never compared with it. Sources: MedlinePlus
 * (lipids), ADA (blood sugar), AHA (hs-CRP), ACP/NBME/StatPearls tables and common lab ranges for the rest. Labs differ.
 */
export const LAB_NORMAL: Record<BiomarkerKey | "tcHdl" | "tgHdl", string> = {
  total_cholesterol: "under 200",
  ldl: "under 100",
  hdl: "men 40 or more, women 50 or more",
  non_hdl: "under 130",
  triglycerides: "under 150",
  tcHdl: "no standard range",
  tgHdl: "no standard range",
  hba1c: "under 5.7",
  fasting_glucose: "70 to 99",
  fasting_insulin: "about 2.6 to 25",
  creatinine: "0.4 to 1.4",
  blood_urea: "10 to 45",
  uric_acid: "men 3.5 to 7, women 2.6 to 6",
  alt_sgpt: "5 to 40",
  ast_sgot: "5 to 40",
  tsh: "0.27 to 4.2",
  t4_total: "5.1 to 14.1",
  free_t3: "2 to 4.4",
  free_t4: "0.8 to 1.8",
  hs_crp: "under 1 is low, 1 to 3 is average",
  vitamin_d: "20 to 50",
  vitamin_b12: "200 to 800",
  ferritin: "men 20 to 250, women 10 to 120",
  total_testosterone: "men 300 to 1,000, women 18 to 54",
};
