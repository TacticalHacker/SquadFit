"use client";

import type { ReactNode } from "react";
import type { PrPreview } from "@calci/shared";
import { Flame } from "lucide-react";
import { BIG_JUMP_HINT, baselineLine, prBadgeText, prHintText } from "@/lib/plain";

/**
 * Feature 019: the line above Save. A PR turns it into an ember pill (feature 045; turmeric before); a first-ever log reads "Baseline set";
 * otherwise the normal totals line. Fixed height, so Save never moves.
 */
export function PrSummaryLine({
  preview,
  baseline,
  volumeKg,
  compact = false,
  logged = true,
  children,
}: {
  preview: PrPreview | null;
  baseline: boolean;
  volumeKg: number | null;
  /** The normal totals line. */
  children: ReactNode;
  /** Feature 034: one short line (left aligned, 20 px) for the gym set logger's slim footer. */
  compact?: boolean;
  /**
   * Feature 045 (mockup), compact only: is the PR set logged yet? Before: an ember line "80 kg × 8 would be a new PR";
   * after: the ember "New PR" banner with chalk dust. Defaults to logged (the old pill).
   */
  logged?: boolean;
}) {
  // The value is left out on purpose: stepping a PR set updates the badge text in place instead of
  // replaying the fade on every tap. A different set or PR type still fades in.
  const key = preview ? `${preview.setIndex}:${preview.type}` : baseline ? "baseline" : "normal";
  if (compact && preview && logged)
    return (
      <div key={key} className="fade-in relative flex h-11 min-w-0 flex-1 items-center justify-center gap-2 overflow-hidden rounded-lg bg-ember-fill px-3 text-on-ember-fill">
        {/* Chalk dust, as on the mockup's banner: decoration only. */}
        <span aria-hidden className="absolute top-2 left-5 size-1.5 rounded-full bg-on-ember-fill/40" />
        <span aria-hidden className="absolute top-6 left-11 size-1 rounded-full bg-on-ember-fill/40" />
        <span aria-hidden className="absolute top-2.5 right-7 size-1.5 rounded-full bg-on-ember-fill/40" />
        <span aria-hidden className="absolute top-7 right-14 size-1 rounded-full bg-on-ember-fill/40" />
        <span className="truncate font-display text-xl font-extrabold uppercase tracking-wide">{prBadgeText(preview)}</span>
        {preview.bigJump ? <span className="shrink-0 text-xs font-semibold">{BIG_JUMP_HINT}</span> : null}
      </div>
    );
  if (compact)
    return (
      <div key={key} className={`fade-in flex min-w-0 flex-1 items-center gap-1.5 ${preview ? "h-6 justify-center text-[0.8125rem] font-semibold text-ember" : "h-5 text-xs"}`}>
        {preview ? (
          <>
            <Flame aria-hidden size={16} strokeWidth={2} className="shrink-0" />
            <span className="truncate">{prHintText(preview)}</span>
            {preview.bigJump ? <span className="shrink-0 text-warning">{BIG_JUMP_HINT}</span> : null}
          </>
        ) : baseline && volumeKg !== null ? (
          <span className="truncate text-muted">{baselineLine(volumeKg)}</span>
        ) : (
          <span className="truncate text-muted">{children}</span>
        )}
      </div>
    );
  return (
    <div className="flex h-12 flex-col items-center justify-center text-center text-sm">
      <div key={key} className="fade-in flex flex-col items-center">
        {preview ? (
          <>
            <span className="rounded-full bg-ember-fill px-3 py-0.5 font-semibold text-on-ember-fill">{prBadgeText(preview)}</span>
            {preview.bigJump ? <span className="mt-0.5 text-xs text-warning">{BIG_JUMP_HINT}</span> : null}
          </>
        ) : baseline && volumeKg !== null ? (
          <span className="text-muted">{baselineLine(volumeKg)}</span>
        ) : (
          <span className="text-muted">{children}</span>
        )}
      </div>
    </div>
  );
}
