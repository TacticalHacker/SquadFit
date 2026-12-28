"use client";

import type { ReactNode } from "react";
import type { PrPreview } from "@calci/shared";
import { BIG_JUMP_HINT, baselineLine, prBadgeText } from "@/lib/plain";

/**
 * Feature 019: the line above Save. A PR turns it into an ember pill (feature 045; turmeric before); a first-ever log reads "Baseline set";
 * otherwise the normal totals line. Fixed height, so Save never moves.
 */
export function PrSummaryLine({
  preview,
  baseline,
  volumeKg,
  compact = false,
  children,
}: {
  preview: PrPreview | null;
  baseline: boolean;
  volumeKg: number | null;
  /** The normal totals line. */
  children: ReactNode;
  /** Feature 034: one short line (left aligned, 20 px) for the gym set logger's slim footer. */
  compact?: boolean;
}) {
  // The value is left out on purpose: stepping a PR set updates the badge text in place instead of
  // replaying the fade on every tap. A different set or PR type still fades in.
  const key = preview ? `${preview.setIndex}:${preview.type}` : baseline ? "baseline" : "normal";
  if (compact)
    return (
      <div key={key} className="fade-in flex h-5 min-w-0 flex-1 items-center gap-1.5 text-xs">
        {preview ? (
          <>
            <span className="shrink-0 rounded-full bg-ember-fill px-2 font-semibold leading-5 text-on-ember-fill">{prBadgeText(preview)}</span>
            {preview.bigJump ? <span className="truncate text-warning">{BIG_JUMP_HINT}</span> : null}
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
