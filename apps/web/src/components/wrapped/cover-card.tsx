import { ChevronDown } from "lucide-react";
import type { WrappedResponse } from "@calci/shared";
import { WRAPPED_COPY, wrappedWeeksLine } from "@/lib/plain";

/** A hint of the race to come: the turmeric bar is you. */
const BARS = [100, 84, 75, 63, 44];

export function CoverCard({ period }: { period: WrappedResponse["period"] }) {
  return (
    <div className="flex h-full flex-col px-6 pb-4">
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-5">
        <div aria-hidden className="flex flex-col gap-2.5">
          {BARS.map((width, i) => (
            <span key={width} style={{ width: `${width}%` }} className={`h-[18px] rounded-full ${i === 1 ? "bg-accent-fill" : "bg-surface-2"}`} />
          ))}
        </div>
        <h2 className="font-[family-name:var(--font-plex-sans-display)] text-[2.5rem] leading-[1.1] font-bold tracking-tight">
          {WRAPPED_COPY.coverTitle}
        </h2>
        {period.weeks.length > 0 ? <p className="text-ink-2">{wrappedWeeksLine(period.weeks.length, period.start, period.end)}</p> : null}
        <p className="rounded-lg bg-surface px-4 py-3">
          <span className="block text-xs text-muted">{WRAPPED_COPY.coverInsideLabel}</span>
          <span className="text-sm font-semibold">{WRAPPED_COPY.coverInside}</span>
        </p>
      </div>
      <p className="flex flex-col items-center text-sm text-ink-2">
        {WRAPPED_COPY.coverHint}
        <ChevronDown aria-hidden size={18} strokeWidth={1.75} />
      </p>
    </div>
  );
}
