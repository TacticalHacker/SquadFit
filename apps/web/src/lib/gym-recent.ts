import { addDays, type GymExerciseView, type MuscleGroup } from "@calci/shared";

/**
 * Workouts refresh: the "Recent" chips and "Repeat last session", derived in the browser from the GymView. Each
 * exercise only carries its latest earlier entry (`last`) plus the viewed day's `entry`, so "sessions" here are the
 * dates those latest entries fall on. Nothing is sent to the server.
 */

export const RECENT_DAYS = 14;
export const RECENT_MAX = 8;

export type RecentChip = { exerciseId: string; name: string; date: string; detail: string | null };

type Ex = Pick<GymExerciseView, "exerciseId" | "name" | "group" | "kind" | "entry" | "last">;

const detailOf = (kind: Ex["kind"], top: { weightKg: number; reps: number } | null, minutes: number) =>
  kind === "cardio" ? (minutes > 0 ? `${minutes} min` : null) : top ? `${top.weightKg}×${top.reps}` : null;

/**
 * Up to 8 exercises logged in the 14 days before `date`, most recent first, with their last top set. Exercises already
 * logged on `date` are left out, so mid-session the row shows what's left to do.
 */
export function recentChips(exercises: readonly Ex[], date: string): RecentChip[] {
  const from = addDays(date, -RECENT_DAYS);
  const out: RecentChip[] = [];
  for (const e of exercises) {
    if (e.entry) continue;
    if (e.last && e.last.date >= from && e.last.date < date) {
      out.push({ exerciseId: e.exerciseId, name: e.name, date: e.last.date, detail: detailOf(e.kind, e.last.top, e.last.minutes) });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, RECENT_MAX);
}

export type RepeatSession<T extends Ex = Ex> = { date: string; group: MuscleGroup; exercises: T[] };

const weekday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();

function mainGroup(list: readonly Ex[]): MuscleGroup {
  const counts = new Map<MuscleGroup, number>();
  for (const e of list) if (e.group !== "cardio") counts.set(e.group, (counts.get(e.group) ?? 0) + 1);
  let best: MuscleGroup = list[0]!.group;
  let n = 0;
  for (const [g, c] of counts) if (c > n) [best, n] = [g, c];
  return best;
}

/**
 * The session to repeat on `today`: the most recent one whose main group matches the member's most common main
 * group on this weekday; otherwise the most recent one. Null when there is nothing earlier to repeat.
 */
export function pickRepeatSession<T extends Ex>(exercises: readonly T[], today: string): RepeatSession<T> | null {
  const byDate = new Map<string, T[]>();
  for (const e of exercises) if (e.last && e.last.date < today) byDate.set(e.last.date, [...(byDate.get(e.last.date) ?? []), e]);
  const sessions = [...byDate.entries()]
    .map(([date, list]) => ({ date, group: mainGroup(list), exercises: list }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  if (sessions.length === 0) return null;

  const tally = new Map<MuscleGroup, number>();
  for (const s of sessions) if (weekday(s.date) === weekday(today)) tally.set(s.group, (tally.get(s.group) ?? 0) + 1);
  let usual: MuscleGroup | null = null;
  let n = 0;
  for (const [g, c] of tally) if (c > n) [usual, n] = [g, c];
  return (usual && sessions.find((s) => s.group === usual)) || sessions[0]!;
}
