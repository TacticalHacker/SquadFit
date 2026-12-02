/**
 * Feature 025: draft (unticked) sets on earlier days, for the once-only "Yesterday: 3 sets not ticked · Review" line.
 * Entries are the member's own, already limited by the caller to the editable days before today.
 */
export function draftSetsByDay(
  entries: readonly { date: string; kind?: "gym"; exerciseKind?: "strength" | "cardio"; sets?: readonly { completed: boolean }[] }[],
): { date: string; sets: number }[] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    if (e.kind !== "gym" || e.exerciseKind === "cardio") continue;
    const n = (e.sets ?? []).filter((s) => !s.completed).length;
    if (n > 0) counts.set(e.date, (counts.get(e.date) ?? 0) + n);
  }
  return [...counts.entries()].map(([date, sets]) => ({ date, sets })).sort((a, b) => (a.date < b.date ? 1 : -1));
}
