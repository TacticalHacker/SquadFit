"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { MUSCLE_GROUPS, MUSCLE_GROUP_LABELS, type MuscleGroup } from "@calci/shared";

/** Sticky, sideways-scrolling muscle-group tab bar with underlines (FR-003). Only this bar scrolls sideways, never the page. */
/** "today" = the exercises logged (or drafted) on this day, across every group. */
export type GymTab = MuscleGroup | "today";

export function MusclePills({
  value,
  onChange,
  dimmed,
  showToday,
  lead,
}: {
  value: GymTab;
  onChange: (g: GymTab) => void;
  dimmed: boolean;
  /** Offer the "Today" tab (only once something is logged or drafted on this day). */
  showToday: boolean;
  /** Feature 036: a button kept at the start of the bar, outside the sideways scroll (the search button). */
  lead?: ReactNode;
}) {
  const tabs: readonly GymTab[] = showToday ? ["today", ...MUSCLE_GROUPS] : MUSCLE_GROUPS;
  const selected = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [value]);
  const bar = (
    <div role="group" aria-label="Muscle group" className={`no-scrollbar fade-right flex snap-x overflow-x-auto px-2 ${lead ? "min-w-0 flex-1 pl-0" : "-mx-4"}`}>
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
  if (!lead) return bar;
  return (
    <div className="-mx-4 flex items-center pl-2">
      {lead}
      {bar}
    </div>
  );
}
