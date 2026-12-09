import {
  applyPastAnswer,
  findGymExercise,
  gymTotals,
  isOneArmName,
  openEquipment,
  supportsOneArm,
  type PastAnswer,
} from "@calci/shared";
import type { Deps } from "./deps";
import { getLibrary } from "./gym-library";

/**
 * Feature 029 (FR-020): apply the member's one-time answer to every unclassified set of one of their exercises, on any
 * date. Only equipment, weight (when halved) and the derived volume change: `updatedAt`, ticks, set times, calories and
 * jump confirmations stay, so history stays as trusted as it was. Returns the days changed. Never log sets or weights.
 */
export async function answerPastLogs(userId: string, exerciseId: string, answer: PastAnswer, deps: Pick<Deps, "gym" | "catalog" | "now">): Promise<number> {
  const entries = await deps.gym.listEntriesByExercise(userId, exerciseId);
  const library = findGymExercise(exerciseId, await getLibrary(deps));
  let days = 0;
  for (const e of entries) {
    if (e.kind !== "gym" || !e.sets) continue;
    const options = (library?.equipment ?? openEquipment(e.name)).options;
    const answered = applyPastAnswer(e.sets, answer, options);
    if (!answered) continue;
    // An own "Single arm …" exercise that matched nothing still says it was one arm.
    const sets = answered.map((s, i) => (!e.sets![i]!.equipment && isOneArmName(e.name) && supportsOneArm(s.equipment) ? { ...s, oneArm: true } : s));
    const entry = { ...e, kind: "gym" as const, sets, volumeKg: gymTotals(sets).volumeKg };
    if ((await deps.gym.rewriteEntries(userId, entry, [{ workoutId: exerciseId, updatedAt: e.updatedAt }])) === "ok") days++;
  }
  return days;
}
