"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { MUSCLE_REGIONS, MUSCLE_REGION_LABELS, MUSCLE_REGION_SIDE, formatSetShort, type DayMuscleLoad, type MuscleRegion, type WrappedChapter } from "@calci/shared";
import { MuscleFigure } from "@/components/muscle-figure";
import { CHAPTER_COPY, muscleLine } from "@/lib/plain";

/**
 * The period's sets as a heat map: steps are relative to the most-trained region (a whole season would put every
 * region in the top step of the day map), so the figure shows where the work went.
 */
function seasonLoad(muscles: WrappedChapter["muscles"]): DayMuscleLoad {
  const top = Math.max(0, ...muscles.map((m) => m.score));
  const score = new Map(muscles.map((m) => [m.region, m.score]));
  const load = {} as DayMuscleLoad;
  for (const region of MUSCLE_REGIONS) {
    const s = score.get(region) ?? 0;
    const step = s <= 0 || top <= 0 ? 0 : (Math.max(1, Math.ceil((s / top) * 3)) as 1 | 2 | 3);
    load[region] = { direct: Math.round(s), indirect: 0, score: s, step };
  }
  return load;
}

/**
 * Feature 046: the caller's own chapter (PRs, sessions that beat the last one, heaviest set, muscle map). Only the
 * caller ever sees it, and it never goes on the share image.
 */
export function ChapterCard({ chapter }: { chapter: WrappedChapter }) {
  const load = seasonLoad(chapter.muscles);
  const top = chapter.muscles.slice(0, 3);
  const [selected, setSelected] = useState<MuscleRegion | null>(top[0]?.region ?? null);
  const shown = selected ? chapter.muscles.find((m) => m.region === selected) : undefined;
  const lift = chapter.biggestLift;

  return (
    <div className="flex h-full flex-col justify-center gap-3 px-5 pb-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="eyebrow">{CHAPTER_COPY.eyebrow}</h2>
        <span className="flex items-center gap-1 text-xs text-muted">
          <Lock aria-hidden size={14} strokeWidth={1.75} />
          {CHAPTER_COPY.private}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <p className="rounded-card bg-surface px-4 py-3">
          <span className="num block text-6xl text-ember">{chapter.prs}</span>
          <span className="block text-xs text-muted">{CHAPTER_COPY.prsUnit}</span>
        </p>
        <p className="rounded-card bg-surface px-4 py-3">
          <span className="num block text-6xl">{chapter.liftsImproved}</span>
          <span className="block text-xs text-muted">{CHAPTER_COPY.improved}</span>
        </p>
      </div>
      {lift ? (
        <p className="rounded-card bg-surface px-4 py-3">
          <span className="eyebrow block">{CHAPTER_COPY.biggestLift}</span>
          <span className="num block text-4xl text-accent">{formatSetShort({ weightKg: lift.weightKg, reps: lift.reps, equipment: lift.equipment ?? undefined, oneArm: lift.oneArm })}</span>
          <span className="block truncate text-sm text-ink-2">{lift.name}</span>
        </p>
      ) : null}
      {chapter.muscles.length > 0 ? (
        <section aria-label={CHAPTER_COPY.muscles} className="rounded-card bg-surface px-4 py-3">
          <h3 className="eyebrow">{CHAPTER_COPY.muscles}</h3>
          <div className="flex justify-center gap-6">
            {(["front", "back"] as const).map((side) => (
              <MuscleFigure key={side} side={side} load={load} selected={selected} onSelect={setSelected} onToggle={(r) => setSelected((s) => (s === r ? null : r))} />
            ))}
          </div>
          <p aria-live="polite" className="min-h-5 text-center text-sm font-semibold">
            {shown ? muscleLine(MUSCLE_REGION_LABELS[shown.region], shown.score) : null}
          </p>
          <p className="text-center text-xs text-muted">{top.map((m) => `${MUSCLE_REGION_LABELS[m.region]} (${MUSCLE_REGION_SIDE[m.region] === "front" ? CHAPTER_COPY.front : CHAPTER_COPY.back})`).join(" · ")}</p>
        </section>
      ) : null}
    </div>
  );
}
