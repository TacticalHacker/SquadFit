"use client";

import { MUSCLE_GROUP_LABELS, type GymExerciseView } from "@calci/shared";
import { Check, ChevronRight, CloudOff, Plus } from "lucide-react";
import { SYNC_COPY, notTickedLabel } from "@/lib/plain";
import { AiBadge } from "./ai-badge";

const nf = new Intl.NumberFormat("en");

const km = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

/** "3 sets · 1,920 kg", "25 min" or "51 min · 4.04 km" (US3-5). Ticked sets only: unticked ones are drafts (feature 025). */
export function gymEntrySummary(entry: NonNullable<GymExerciseView["entry"]>): string {
  if (entry.sets) {
    const n = entry.sets.filter((s) => s.completed).length;
    return `${n} ${n === 1 ? "set" : "sets"} · ${nf.format(entry.volumeKg ?? 0)} kg`;
  }
  return entry.distanceKm != null ? `${entry.minutes} min · ${km.format(entry.distanceKm)} km` : `${entry.minutes} min`;
}

/** Feature 025: draft (unticked) sets saved on this entry. */
const draftSets = (entry: GymExerciseView["entry"]) => (entry?.sets ?? []).filter((s) => !s.completed).length;
const tickedSets = (entry: GymExerciseView["entry"]) => (entry?.sets ?? []).filter((s) => s.completed).length;

export function ExerciseList({
  exercises,
  drafts,
  unsent,
  showGroup,
  canAdd,
  editable,
  onOpen,
  onEdit,
  onAddCustom,
}: {
  exercises: GymExerciseView[];
  drafts: ReadonlySet<string>;
  /** Feature 031: drafts holding sets an automatic save couldn't send. */
  unsent: ReadonlySet<string>;
  showGroup: boolean;
  canAdd: boolean;
  /** Draft sets are labelled only while the day can be edited; a locked day shows ticked sets only. */
  editable: boolean;
  onOpen: (exerciseId: string) => void;
  onEdit: (exerciseId: string) => void;
  onAddCustom: () => void;
}) {
  return (
    <ul className="-mx-2 divide-y divide-hairline">
      {exercises.length === 0 ? (
        <li className="px-4 py-6 text-center text-sm text-muted">No exercises match.</li>
      ) : null}
      {exercises.map((e) => {
        const logged = e.entry;
        const draft = drafts.has(e.exerciseId);
        const unticked = editable && logged?.sets ? draftSets(logged) : 0;
        // A strength entry with nothing ticked has no done summary (its sets are drafts).
        const done = logged && (!logged.sets || tickedSets(logged) > 0);
        return (
          <li key={e.exerciseId}>
            <div className="flex items-stretch">
              <button
                type="button"
                onClick={() => onOpen(e.exerciseId)}
                className="flex min-h-14 min-w-0 flex-1 touch-manipulation items-center gap-3 rounded-md px-2 py-2 text-left transition-colors duration-150 hover:bg-press active:bg-press active:duration-0"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{e.name}</span>
                  <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    {showGroup ? <span>{MUSCLE_GROUP_LABELS[e.group]}</span> : null}
                    {!e.isBuiltIn ? <span>Yours</span> : null}
                    {unticked > 0 ? (
                      <span className="font-medium text-warning">{notTickedLabel(unticked)}</span>
                    ) : done ? (
                      // Feature 045: `success` is chalk now, so a done exercise reads as chalked off (no green).
                      <span className="inline-flex items-center gap-1 font-medium text-success">
                        <Check aria-hidden size={14} strokeWidth={1.75} />
                        {gymEntrySummary(logged)} · {logged.calories} kcal
                      </span>
                    ) : null}
                    {unsent.has(e.exerciseId) ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 font-medium text-warning">
                        <CloudOff aria-hidden size={12} strokeWidth={1.75} />
                        {SYNC_COPY.notSent}
                      </span>
                    ) : draft ? (
                      <span className="rounded-full bg-surface-2 px-2 font-medium text-ink">Draft</span>
                    ) : null}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" size={18} strokeWidth={1.75} className="shrink-0 text-muted" />
              </button>
              {!e.isBuiltIn && canAdd ? (
                <button
                  type="button"
                  onClick={() => onEdit(e.exerciseId)}
                  aria-label={`Edit ${e.name}`}
                  className="min-h-14 min-w-11 touch-manipulation rounded-md px-3 text-sm text-muted transition-colors duration-150 hover:bg-press hover:text-ink active:bg-press active:duration-0"
                >
                  Edit
                </button>
              ) : null}
            </div>
            {logged?.aiNote ? <AiBadge reason={logged.aiNote} subject={e.name} /> : null}
          </li>
        );
      })}
      {canAdd ? (
        <li>
          <button
            type="button"
            onClick={onAddCustom}
            className="flex min-h-14 w-full touch-manipulation items-center gap-2 rounded-md px-2 text-left font-medium text-accent transition-colors duration-150 hover:bg-press active:bg-press active:duration-0"
          >
            <Plus aria-hidden size={18} strokeWidth={1.75} />
            Custom Exercise
          </button>
        </li>
      ) : null}
    </ul>
  );
}
