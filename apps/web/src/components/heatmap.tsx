"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { HEATMAP_WEEKS, type MemberProfile } from "@calci/shared";
import { HEAT_LEGEND, heatDayLine, heatSummary } from "@/lib/plain";
import { cardClass } from "./form-bits";

type Cell = MemberProfile["heatmap"]["cells"][number];

const SHADE = ["bg-line", "bg-accent/20", "bg-accent/40", "bg-accent/70", "bg-accent"] as const;
const ROW_LABELS = ["Mon", "", "Wed", "", "Fri", "", ""] as const;
const month = (d: string) => new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/** Month label per week column: the column holding the 1st, plus the first column when the next label is ≥ 3 columns away. */
function monthLabels(cells: readonly Cell[]): { week: number; label: string }[] {
  const out: { week: number; label: string }[] = [];
  cells.forEach((c, i) => {
    if (c.date.endsWith("-01")) out.push({ week: Math.floor(i / 7), label: month(c.date) });
  });
  if (cells[0] && (out[0]?.week ?? Infinity) >= 3) out.unshift({ week: 0, label: month(cells[0].date) });
  return out;
}

/**
 * 12 Monday-first weeks, one square per day; shades = active minutes (feature 011, FR-005). Hover, tap or arrow keys
 * show the day in the header; today (the last cell) carries an accent ring.
 */
export function Heatmap({ cells, headingId, title }: { cells: Cell[]; headingId: string; title: string }) {
  const [active, setActive] = useState<number | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const today = cells.length - 1;
  const trained = cells.filter((c) => c.level > 0).length;
  const focusable = active ?? today;
  const shown = active !== null ? cells[active] : undefined;

  const move = (e: KeyboardEvent, i: number) => {
    const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = Math.min(today, Math.max(0, i + step));
    grid.current?.querySelector<HTMLButtonElement>(`[data-i="${next}"]`)?.focus();
  };
  const hover = (e: PointerEvent, i: number) => {
    if (e.pointerType === "mouse") setActive(i);
  };

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={headingId} className="text-xl font-semibold">
          {title}
        </h2>
        <p aria-live="polite" className={`text-sm tabular-nums ${shown ? "text-ink-2" : "text-muted"}`}>
          {shown ? heatDayLine(shown) : heatSummary(trained, HEATMAP_WEEKS)}
        </p>
      </div>
      <div className={`${cardClass} p-3`}>
        <div className="flex w-fit flex-col gap-2 [--cell:16px] sm:[--cell:18px]">
          <div
            ref={grid}
            role="group"
            aria-label={`Training heatmap: ${heatSummary(trained, HEATMAP_WEEKS)}`}
            className="grid gap-[3px]"
            style={{ gridTemplateColumns: `auto repeat(${HEATMAP_WEEKS}, var(--cell))`, gridTemplateRows: `auto repeat(7, var(--cell))` }}
            onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
          >
            {monthLabels(cells).map((m) => (
              <span key={m.week} aria-hidden className="whitespace-nowrap text-[11px] leading-4 text-faint" style={{ gridRow: 1, gridColumn: m.week + 2 }}>
                {m.label}
              </span>
            ))}
            {ROW_LABELS.map((l, r) =>
              l ? (
                <span key={l} aria-hidden className="self-center pr-1 text-[11px] leading-none text-faint" style={{ gridRow: r + 2, gridColumn: 1 }}>
                  {l}
                </span>
              ) : null,
            )}
            {cells.map((c, i) => {
              const ring = i === today ? "ring-[1.5px] ring-accent" : i === active ? "ring-[1.5px] ring-ink-2" : "";
              return (
                <button
                  key={c.date}
                  type="button"
                  data-i={i}
                  tabIndex={i === focusable ? 0 : -1}
                  aria-label={`${heatDayLine(c)}${i === today ? " (today)" : ""}`}
                  aria-pressed={i === active}
                  className={`size-(--cell) rounded-[3px] ${SHADE[c.level] ?? SHADE[0]} ${ring}`}
                  style={{ gridRow: (i % 7) + 2, gridColumn: Math.floor(i / 7) + 2 }}
                  onPointerEnter={(e) => hover(e, i)}
                  onClick={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onKeyDown={(e) => move(e, i)}
                />
              );
            })}
          </div>
          <div className="flex items-center justify-end gap-1 text-[11px] text-muted">
            <span aria-hidden>Less</span>
            {SHADE.map((s, l) => (
              <span key={s} title={HEAT_LEGEND[l]} className={`size-2.5 rounded-[2px] ${s}`}>
                <span className="sr-only">{HEAT_LEGEND[l]}</span>
              </span>
            ))}
            <span aria-hidden>More</span>
          </div>
        </div>
      </div>
    </>
  );
}
