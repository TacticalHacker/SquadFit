"use client";

import { useEffect, useRef } from "react";
import { MUSCLE_GROUPS, MUSCLE_GROUP_LABELS, type MuscleGroup } from "@calci/shared";

/** Sticky, sideways-scrolling muscle-group tab bar with underlines (FR-003). Only this bar scrolls sideways, never the page. */
/** "today" = the exercises logged (or drafted) on this day, across every group. */
export type GymTab = MuscleGroup | "today";

export function MusclePills({
  value,
  onChange,
  dimmed,
  showToday,
}: {
  value: GymTab;
  onChange: (g: GymTab) => void;
  dimmed: boolean;
  /** Offer the "Today" tab (only once something is logged or drafted on this day). */
  showToday: boolean;
}) {
  const tabs: readonly GymTab[] = showToday ? ["today", ...MUSCLE_GROUPS] : MUSCLE_GROUPS;
  const selected = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [value]);
  return (
    <div role="group" aria-label="Muscle group" className="no-scrollbar fade-right -mx-4 flex snap-x overflow-x-auto px-2">
      {tabs.map((g) => {
        const active = g === value && !dimmed;
        return (
          <button
            key={g}
            ref={g === value ? selected : undefined}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(g)}
            className={`min-h-11 shrink-0 snap-start border-b-2 px-3 text-sm font-medium transition-colors duration-150 ${
              active ? "border-accent-fill text-accent" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {g === "today" ? "Today" : MUSCLE_GROUP_LABELS[g]}
          </button>
        );
      })}
    </div>
  );
}
