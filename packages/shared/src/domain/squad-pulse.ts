import { localDate } from "./day";

/** Feature 023: how long after a qualifying save a member shows as "training now" (server constant). */
export const TRAINING_NOW_MINUTES = 45;

export interface PulseFacts {
  trainedToday: boolean;
  trainingNow: boolean;
  /** The latest qualifying save today, for ordering only: never leaves the server (constitution VI 2.9.0). */
  lastAt: string | null;
}

/**
 * One member's strip state, from their own timezone. Training now needs the opt-in, a save on today's date and less
 * than `TRAINING_NOW_MINUTES` since it.
 */
export function memberPulse(
  member: { timezone: string; showTrainingNow: boolean },
  stats: { lastWorkoutDate?: string | null; lastDone?: { at: string; date: string } | null } | null,
  now: Date,
): PulseFacts {
  const today = localDate(now, member.timezone);
  const trainedToday = stats?.lastWorkoutDate === today;
  const done = stats?.lastDone && stats.lastDone.date === today ? stats.lastDone : null;
  const fresh = done !== null && now.getTime() - Date.parse(done.at) < TRAINING_NOW_MINUTES * 60_000;
  return { trainedToday, trainingNow: trainedToday && member.showTrainingNow && fresh, lastAt: trainedToday && done ? done.at : null };
}

/** Strip order: you; training now (latest first); trained today (latest first); not yet (by name). */
export function orderPulse<R extends PulseFacts & { isYou: boolean; displayName: string }>(rows: readonly R[]): R[] {
  const rank = (r: R) => (r.isYou ? 0 : r.trainingNow ? 1 : r.trainedToday ? 2 : 3);
  return [...rows].sort(
    (a, b) => rank(a) - rank(b) || (b.lastAt ?? "").localeCompare(a.lastAt ?? "") || a.displayName.localeCompare(b.displayName),
  );
}
