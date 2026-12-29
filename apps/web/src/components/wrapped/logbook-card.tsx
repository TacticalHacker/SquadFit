import { Star } from "lucide-react";
import type { WrappedLogbook, WrappedResponse, WrappedRunner } from "@calci/shared";
import { LOGBOOK_COPY, favouriteLine, logbookPaceLine, loggedLine, signatureLine, squareKeyLine } from "@/lib/plain";

/** At most this many squares on the wall; past it, one square stands for several entries. */
const MAX_SQUARES = 480;

/**
 * Feature 046: the squad logbook. Every exercise and activity each runner logged is a chalk square (yours lime), one
 * row of squares per runner in finishing order. No rank numbers and nothing about who logged least: a member with one
 * entry is just "1 logged". Counts and built-in exercise names only (constitution VI).
 */
export function LogbookCard({ period, logbook, runners }: { period: WrappedResponse["period"]; logbook: WrappedLogbook; runners: readonly WrappedRunner[] }) {
  const byId = new Map(runners.map((r) => [r.userId, r]));
  const per = Math.max(1, Math.ceil(logbook.total / MAX_SQUARES));
  const pace = logbookPaceLine(logbook.total, period.start, period.end);
  const rows = logbook.runners.filter((r) => r.entries > 0 && byId.has(r.userId));

  return (
    <div className="flex h-full flex-col justify-center gap-3 px-5 pb-4">
      <div>
        <h2 className="eyebrow">{LOGBOOK_COPY.eyebrow}</h2>
        <p className="num text-[6.5rem] text-accent">{logbook.total}</p>
        <p className="font-display text-2xl leading-none font-extrabold uppercase">{LOGBOOK_COPY.unit}</p>
        {pace ? <p className="mt-1 text-sm text-muted">{pace}</p> : null}
      </div>

      <ul className="flex flex-col gap-2.5">
        {rows.map((row) => {
          const runner = byId.get(row.userId)!;
          const squares = Math.max(1, Math.round(row.entries / per));
          return (
            <li key={row.userId} className="flex flex-col gap-1">
              <p className="flex items-baseline justify-between gap-2 text-xs">
                <span className={`truncate ${runner.isYou ? "font-semibold text-accent" : "text-ink-2"}`}>
                  {runner.isYou ? LOGBOOK_COPY.you : runner.displayName} · {loggedLine(row.entries)}
                </span>
                {row.signature ? <span className="shrink-0 truncate text-muted">{signatureLine(row.signature.name, row.signature.count)}</span> : null}
              </p>
              <span aria-hidden className="flex flex-wrap gap-[2px]">
                {Array.from({ length: squares }, (_, i) => (
                  <span key={i} className={`size-[7px] rounded-[2px] ${runner.isYou ? "bg-accent-fill" : "bg-ink-2"}`} />
                ))}
              </span>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-col gap-1">
        {logbook.top ? (
          <p className="flex items-center gap-2 rounded-card bg-surface px-4 py-3 text-sm">
            <Star aria-hidden size={18} strokeWidth={1.75} className="shrink-0 text-ember" />
            <span className="min-w-0">
              <span className="eyebrow block">{LOGBOOK_COPY.favourite}</span>
              <span className="block truncate font-semibold">{favouriteLine(logbook.top.name, logbook.top.count)}</span>
            </span>
          </p>
        ) : null}
        {per > 1 ? <p className="text-center text-xs text-muted">{squareKeyLine(per)}</p> : null}
      </div>
    </div>
  );
}
