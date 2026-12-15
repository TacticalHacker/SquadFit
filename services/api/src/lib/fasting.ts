import { addDays, buildFastingView, fastedToday, fastingRatio, hitDayOf, localDate, mealTimes, walkFasts, type FastingView } from "@calci/shared";
import type { Deps } from "./deps";
import { fastingSettingsOf, type ProfileItem } from "./profile-repo";

/**
 * Fasting tracker (personal only): derived on read from the member's own meal log times (today − 8 … today) and their
 * manual overrides. Never feeds points, streaks, titles, the feed or share images. Never logs times or entries.
 */
const LOOKBACK_DAYS = 8;
const EVENT_LOOKBACK_MS = 10 * 86_400_000;

type FastingProfile = Pick<
  ProfileItem,
  "userId" | "timezone" | "dailyCalorieTarget" | "dailyProteinTarget" | "fastingEnabled" | "fastingPlan" | "fastingDailyHours" | "fastingWindowOpensAt" | "showFastingToSquad" | "fastingNoteSeen"
>;

async function loadInputs(p: FastingProfile, deps: Deps, now: Date) {
  const today = localDate(now, p.timezone);
  const [entries, events] = await Promise.all([
    deps.food.listEntriesInRange(p.userId, addDays(today, -LOOKBACK_DAYS), today),
    deps.fasting.listEvents(p.userId, new Date(now.getTime() - EVENT_LOOKBACK_MS).toISOString()),
  ]);
  return { entries, events };
}

/** Today's fasting card, or null when the tracker is off. */
export async function loadFastingView(p: FastingProfile, deps: Deps): Promise<FastingView | null> {
  const settings = fastingSettingsOf(p);
  if (!settings.enabled) return null;
  const now = deps.now();
  const { entries, events } = await loadInputs(p, deps, now);
  return buildFastingView({
    settings,
    entries,
    events,
    now,
    timezone: p.timezone,
    target: p.dailyCalorieTarget,
    proteinTarget: p.dailyProteinTarget ?? null,
  });
}

/** The opt-in squad marker: only for members who turned on both the tracker and "Show squad I'm fasting today". */
export async function fastingMarker(p: FastingProfile, deps: Deps): Promise<boolean> {
  const settings = fastingSettingsOf(p);
  if (!settings.enabled || !settings.showToSquad) return false;
  const now = deps.now();
  const { entries, events } = await loadInputs(p, deps, now);
  const ratio = fastingRatio(settings);
  const t = walkFasts({ meals: mealTimes(entries, p.timezone), events, plan: ratio, windowOpensAt: settings.windowOpensAt, timezone: p.timezone, now });
  return fastedToday(t, ratio, now, p.timezone, hitDayOf(settings.plan));
}

/** Best effort: a failed read hides the marker rather than failing the squad page. Logs only the error name. */
export async function safeFastingMarker(p: FastingProfile, deps: Deps): Promise<boolean> {
  try {
    return await fastingMarker(p, deps);
  } catch (err) {
    console.error("fasting marker failed", err instanceof Error ? err.name : "unknown");
    return false;
  }
}

/** MCP `get_full_context`: the member's own fasting state, or null when the tracker is off. */
export async function fastingContext(userId: string, deps: Deps) {
  const p = await deps.profiles.get(userId);
  if (!p) return null;
  const view = await loadFastingView(p, deps);
  if (!view) return null;
  const now = deps.now().getTime();
  return {
    plan: view.plan,
    state: view.phase,
    startAt: view.startAt,
    hoursFasted: view.startAt ? Math.min(20, Math.round(((now - Date.parse(view.startAt)) / 3_600_000) * 10) / 10) : null,
    windowOpensAt: view.opensAt,
    windowClosesAt: view.closesAt,
    lastMealAt: view.lastMealAt,
    windowHitLast7Days: view.last7Hit,
    lowIntake3d: view.lowIntake,
  };
}
