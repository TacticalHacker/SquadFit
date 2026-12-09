import {
  GYM_EXERCISES,
  GYM_MAX_SETS,
  MERGED_EXERCISES,
  buildLibrary,
  findGymExercise,
  gymTotals,
  isOneArmName,
  matchDuplicate,
  openEquipment,
  supportsOneArm,
  variantLabel,
  type DuplicateMatch,
  type GymSet,
} from "@calci/shared";
import type { CatalogRepo } from "./catalog-repo";
import type { GymRepo, OwnExerciseItem } from "./gym-repo";
import { refreshSquadStats, type StatsDeps } from "./squad-stats";
import type { EntryItem } from "./workout-repo";

/**
 * Feature 029 (FR-018, FR-019): folds duplicate exercises (merged built-ins, admin-added and members' own) into their
 * library exercise and gives old sets the equipment where there is only one sensible answer; ambiguous ones are left
 * for the member's one-time question. Dry run unless `apply`. Safe to repeat. The report holds exercise names and
 * counts only, never members, weights or dates.
 */
export type MigrateDeps = StatsDeps & { gym: GymRepo; catalog: CatalogRepo };

export interface MigrateReport {
  members: number;
  /** "Dumbbell Bicep Curl → Bicep Curl (dumbbell)" → days moved. */
  merges: Record<string, number>;
  /** Own exercises that match nothing and stay as they are. */
  kept: string[];
  daysClassified: number;
  /** Days left for the member's question. */
  daysToAsk: number;
  /** Duplicates left alone because the combined day would exceed the set limit. */
  tooLong: number;
  conflicts: number;
  catalogRetired: string[];
}

const targetName = (m: DuplicateMatch) => {
  const label = variantLabel(m);
  return `${findGymExercise(m.exerciseId, GYM_EXERCISES)!.name}${label ? ` (${label})` : ""}`;
};

export async function migrateEquipment(deps: MigrateDeps, opts: { apply: boolean }): Promise<MigrateReport> {
  const report: MigrateReport = { members: 0, merges: {}, kept: [], daysClassified: 0, daysToAsk: 0, tooLong: 0, conflicts: 0, catalogRetired: [] };
  const catalog = await deps.catalog.list();

  // Admin-added exercises that duplicate a built-in under another id.
  const catalogDup = new Map<string, DuplicateMatch & { from: string }>();
  for (const c of catalog) {
    if (findGymExercise(c.exerciseId, GYM_EXERCISES)) continue; // same id: its days already belong to the built-in
    const match = matchDuplicate(c.name, GYM_EXERCISES);
    if (match) catalogDup.set(c.exerciseId, { ...match, from: c.name });
  }
  const library = buildLibrary(catalog.filter((c) => !catalogDup.has(c.exerciseId)));
  const left = new Set<string>();
  const kept = new Set<string>();

  for (const member of await deps.profiles.listCommunity()) {
    report.members++;
    const own = new Map<string, OwnExerciseItem>((await deps.gym.listOwnExercises(member.userId)).map((o) => [o.exerciseId, o]));
    const ownDup = new Map<string, DuplicateMatch & { from: string }>();
    for (const o of own.values()) {
      const match = matchDuplicate(o.name, library);
      if (match) ownDup.set(o.exerciseId, { ...match, from: o.name });
      else kept.add(o.name);
    }

    const entries = (await deps.workouts.listEntriesInRange(member.userId, "0000-01-01", "9999-12-31")).filter(
      (e) => e.kind === "gym" && e.exerciseKind !== "cardio" && e.sets,
    );

    // Pass 1: classify each entry and say where it belongs.
    const groups = new Map<string, { source: EntryItem; targetId: string; sets: GymSet[]; changed: boolean }[]>();
    for (const e of entries) {
      const merged = MERGED_EXERCISES[e.workoutId];
      const move = merged ? { ...merged, exerciseId: merged.into, from: merged.name } : (catalogDup.get(e.workoutId) ?? ownDup.get(e.workoutId));
      const targetId = move?.exerciseId ?? e.workoutId;
      const info = findGymExercise(targetId, library)?.equipment ?? openEquipment(e.name, own.get(targetId)?.equipment);
      const equipment = move?.equipment ?? (info.ask ? undefined : info.default);
      const oneArm = (move?.oneArm === true || isOneArmName(e.name)) && supportsOneArm(equipment);
      let changed = false;
      const sets = e.sets!.map((s) => {
        if (s.equipment || !equipment) return s;
        changed = true;
        return { ...s, equipment, ...(oneArm ? { oneArm: true } : {}) };
      });
      if (changed) report.daysClassified++;
      if (sets.some((s) => !s.equipment)) report.daysToAsk++;
      if (move) {
        const line = `${move.from} → ${targetName(move)}`;
        report.merges[line] = (report.merges[line] ?? 0) + 1;
      }
      const key = `${e.date}|${targetId}`;
      groups.set(key, [...(groups.get(key) ?? []), { source: e, targetId, sets, changed }]);
    }

    // Pass 2: write each (day, exercise) once, combining duplicates logged on the same day.
    const write = async (entry: EntryItem, replaces: EntryItem[]) => {
      if (!opts.apply) return;
      const result = await deps.gym.rewriteEntries(
        member.userId,
        { ...entry, kind: "gym" },
        replaces.map((r) => ({ workoutId: r.workoutId, updatedAt: r.updatedAt })),
      );
      if (result === "conflict") {
        report.conflicts++;
        for (const r of replaces) left.add(r.workoutId);
      }
    };
    for (const group of groups.values()) {
      const targetId = group[0]!.targetId;
      // The entry already under the target id leads, so its set positions don't move.
      group.sort((a, b) => Number(b.source.workoutId === targetId) - Number(a.source.workoutId === targetId));
      if (group.length === 1 && group[0]!.source.workoutId === targetId && !group[0]!.changed) continue;
      const sets = group.flatMap((g) => g.sets).map((s, i) => ({ ...s, setNumber: i + 1 }));
      if (group.length > 1 && sets.length > GYM_MAX_SETS) {
        report.tooLong++;
        for (const g of group) {
          if (g.source.workoutId !== targetId) left.add(g.source.workoutId);
          if (g.changed) await write({ ...g.source, sets: g.sets, volumeKg: gymTotals(g.sets).volumeKg }, [g.source]);
        }
        continue;
      }
      const all = group.map((g) => g.source);
      const def = findGymExercise(targetId, library);
      const first = all[0]!;
      const aiNote = all.find((e) => e.aiNote)?.aiNote;
      const confirmed = all.find((e) => e.jumpConfirmedAt)?.jumpConfirmedAt;
      await write(
        {
          ...first,
          workoutId: targetId,
          name: def?.name ?? first.name,
          muscleGroup: def?.group ?? first.muscleGroup!,
          sets,
          volumeKg: gymTotals(sets).volumeKg,
          minutes: all.reduce((n, e) => n + e.minutes, 0),
          calories: all.reduce((n, e) => n + e.calories, 0),
          // The earlier time keeps history as trusted as it was (feature 010's jump rule).
          updatedAt: all.map((e) => e.updatedAt).sort()[0]!,
          ...(aiNote ? { aiNote } : {}),
          ...(confirmed ? { jumpConfirmedAt: confirmed } : {}),
        },
        all,
      );
    }

    if (opts.apply) {
      for (const id of ownDup.keys()) {
        if (!left.has(id)) await deps.gym.markOwnExerciseMerged(member.userId, id, ownDup.get(id)!.exerciseId, deps.now().toISOString());
      }
      // Rebuild like the squad backfill: new per-variant lifts, "last time", counting raids; no feed posts.
      await refreshSquadStats(member.userId, deps, { seed: true });
    }
  }

  for (const c of catalog) {
    if (c.status !== "active" || left.has(c.exerciseId) || !catalogDup.has(c.exerciseId)) continue;
    report.catalogRetired.push(c.name);
    if (opts.apply) await deps.catalog.update(c.exerciseId, c.updatedAt, { status: "retired" }, "equipment-migrate", deps.now().toISOString());
  }
  report.kept = [...kept].sort();
  return report;
}
