"use client";

import { forwardRef, useEffect, useState, type ReactNode } from "react";
import type { RaidSegment, RaidSplit } from "@calci/shared";
import { raidOthers, raidSegment } from "@/lib/plain";
import { Avatar } from "./avatar";
import { useMemberColors } from "./member-colors";

const SHADES = ["bg-raid-1", "bg-raid-2", "bg-raid-3"] as const;
/** Workouts strip (compact): you in turmeric, everyone else in neutral shades. */
const OTHER_SHADES = ["bg-raid-others-1", "bg-raid-others-2", "bg-raid-others-3"] as const;
const AVATAR = 24;
/** A segment narrower than this (px) has no room for its own avatar and joins a "+N" chip. */
const MIN_AVATAR_PX = AVATAR + 4;
/** Feature 023: every visible segment is at least this wide, so a small contribution still shows. */
const MIN_SEGMENT = "4px";

type Placed = { seg: RaidSegment; left: number; width: number; shade: string; index: number };
type Mark = { kind: "avatar"; seg: RaidSegment; centre: number } | { kind: "group"; segs: RaidSegment[]; centre: number };

/** Most counted kg first; the sort is stable, so ties keep the server's order (who contributed first). */
export const byKg = <S extends { kg: number }>(segments: readonly S[]): S[] => [...segments].sort((a, b) => b.kg - a.kg);

/**
 * Feature 021 split bar: one segment per member sized to their counted kg, most kg first. Hidden members are one grey "Others" segment that can't be opened. The pace tick sits
 * on top. Positions are % of max(total, target), so overkill fills the bar. `compact` (the Workouts strip, feature 023)
 * is the bar alone: no avatars, no tap readout.
 */
export function RaidSplitBar({
  split,
  totalKg,
  targetKg,
  pct,
  pace,
  compact = false,
}: {
  split: RaidSplit;
  totalKg: number;
  targetKg: number;
  pct: number;
  pace: number | null;
  compact?: boolean;
}) {
  const segments = byKg(split.segments);
  // Feature 045: each friend's own colour where the page provides them; you stay lime. Without a provider: as before.
  const colors = useMemberColors();
  const { othersKg } = split;
  const scale = Math.max(totalKg, targetKg);
  const [open, setOpen] = useState<string | null>(null);
  const [row, setRow] = useState<HTMLUListElement | null>(null);
  const px = useWidth(row);
  const [bar, setBar] = useState<HTMLDivElement | null>(null);
  const barPx = useWidth(bar);

  const placed = layout(segments, scale);
  const end = placed.length > 0 ? placed[placed.length - 1]!.left + placed[placed.length - 1]!.width : 0;
  const others = othersKg > 0 ? { left: end, width: (othersKg / scale) * 100 } : null;
  const marks = placeMarks(placed, px);
  const selected = segments.find((s) => s.userId === open) ?? null;
  const toggle = (id: string) => setOpen((cur) => (cur === id ? null : id));

  return (
    <div className="flex flex-col gap-1.5">
      {compact ? (
        <div
          role="progressbar"
          aria-label="Squad progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, pct)}
          className="relative h-1.5 overflow-hidden rounded-md bg-surface-2"
        >
          {placed.map((p) => (
            <div
              key={p.seg.userId}
              aria-hidden
              className={`absolute inset-y-0 transition-[width] duration-500 ${p.seg.isYou ? "bg-accent-fill" : (colors.fillClass(p.seg.userId) ?? OTHER_SHADES[p.index % OTHER_SHADES.length])}`}
              style={{ left: `${p.left}%`, width: `max(${MIN_SEGMENT}, calc(${p.width}% - 2px))` }}
            />
          ))}
          {others ? (
            <div aria-hidden className="absolute inset-y-0 bg-line-strong" style={{ left: `${others.left}%`, width: `max(${MIN_SEGMENT}, calc(${others.width}% - 2px))` }} />
          ) : null}
          {pace !== null ? (
            <div aria-hidden className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-ink" style={{ left: `calc(${(pace * targetKg * 100) / scale}% - 1px)` }} />
          ) : null}
        </div>
      ) : (
        <Barbell ref={setBar} pct={pct} pace={pace === null ? null : (pace * targetKg * 100) / scale}>
          {placed.map((p) => (
            <button
              key={p.seg.userId}
              type="button"
              aria-label={raidSegment(p.seg.isYou ? "You" : p.seg.displayName, p.seg.kg, p.seg.sessions)}
              aria-pressed={open === p.seg.userId}
              onClick={() => toggle(p.seg.userId)}
              className="absolute inset-y-0 flex touch-manipulation gap-0.5"
              style={{ left: `${p.left}%`, width: `max(${MIN_SEGMENT}, calc(${p.width}% - 2px))` }}
            >
              <Plates count={plateCount(p.width, barPx)} className={`${(p.seg.isYou ? null : colors.fillClass(p.seg.userId)) ?? p.shade} ${p.seg.isYou ? "border-ink border-[1.5px]" : "border-line-strong"}`} />
            </button>
          ))}
          {others ? (
            <div aria-label={raidOthers} role="img" className="absolute inset-y-0 flex gap-0.5" style={{ left: `${others.left}%`, width: `max(${MIN_SEGMENT}, calc(${others.width}% - 2px))` }}>
              <Plates count={plateCount(others.width, barPx)} className="border-line-strong bg-line-strong" />
            </div>
          ) : null}
        </Barbell>
      )}

      {segments.length > 0 && !compact ? (
        <ul ref={setRow} aria-label="Who took part" className="relative h-7">
          {marks.map((m) => (
            <li
              key={m.kind === "avatar" ? m.seg.userId : `g-${m.segs[0]!.userId}`}
              className="absolute top-0 -translate-x-1/2"
              style={{ left: `clamp(${AVATAR / 2}px, ${m.centre}%, calc(100% - ${AVATAR / 2}px))` }}
            >
              {m.kind === "avatar" ? (
                <button
                  type="button"
                  onClick={() => toggle(m.seg.userId)}
                  aria-label={raidSegment(m.seg.isYou ? "You" : m.seg.displayName, m.seg.kg, m.seg.sessions)}
                  className={`block rounded-full ${m.seg.isYou || open === m.seg.userId ? "ring-2 ring-accent" : ""}`}
                >
                  {/* No userId: the league crown is not a raid award. */}
                  <Avatar displayName={m.seg.displayName} avatarUrl={m.seg.avatarUrl} size={AVATAR} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => toggle(m.segs.find((s) => s.userId !== open)?.userId ?? m.segs[0]!.userId)}
                  aria-label={m.segs.map((s) => s.displayName).join(", ")}
                  className="flex h-6 min-w-6 items-center justify-center rounded-full border border-line bg-surface-2 px-1.5 text-xs font-medium text-ink-2"
                >
                  +{m.segs.length}
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {compact ? null : (
        <p aria-live="polite" className="min-h-5 text-sm tabular-nums text-ink-2">
          {selected ? raidSegment(selected.isYou ? "You" : selected.displayName, selected.kg, selected.sessions) : ""}
        </p>
      )}
    </div>
  );
}

/** About one plate per 14 px of a share; every share shows at least one. */
const PLATE_PX = 14;
const plateCount = (widthPct: number, barPx: number) => Math.max(1, Math.floor(((widthPct / 100) * barPx) / PLATE_PX));

function Plates({ count, className }: { count: number; className: string }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} aria-hidden className={`h-full min-w-0 flex-1 rounded-sm border ${className}`} />
      ))}
    </>
  );
}

/**
 * The raid as one barbell the squad loads together: a bar runs the full length (the target), each member's share is a
 * run of plates, most kg first, and the dark tick is where the squad should be by now.
 */
const Barbell = forwardRef<HTMLDivElement, { pct: number; pace: number | null; children: ReactNode }>(function Barbell({ pct, pace, children }, ref) {
  return (
    <div className="flex h-12 items-center gap-0.5">
      <span aria-hidden className="h-2 w-4 shrink-0 rounded-sm bg-line-strong" />
      <span aria-hidden className="h-7 w-2 shrink-0 rounded-sm bg-ink-2" />
      <div
        ref={ref}
        role="progressbar"
        aria-label="Squad progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, pct)}
        className="relative h-full min-w-0 flex-1"
      >
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-sm bg-line-strong" />
        {children}
        {pace !== null ? (
          <div aria-hidden className="pointer-events-none absolute -inset-y-1 z-10 w-0.5 bg-ink" style={{ left: `calc(${pace}% - 1px)` }} title="Where the squad should be by now" />
        ) : null}
      </div>
      <span aria-hidden className="h-5 w-1.5 shrink-0 rounded-sm bg-line-strong" />
    </div>
  );
});

/** A whole-squad bar with no split (contributors hidden): the same barbell, one run of plates. */
export function RaidBarbell({ totalKg, targetKg, pct, pace }: { totalKg: number; targetKg: number; pct: number; pace: number | null }) {
  const [bar, setBar] = useState<HTMLDivElement | null>(null);
  const px = useWidth(bar);
  const scale = Math.max(totalKg, targetKg);
  const width = scale > 0 ? (totalKg / scale) * 100 : 0;
  return (
    <Barbell ref={setBar} pct={pct} pace={pace === null ? null : (pace * targetKg * 100) / scale}>
      {totalKg > 0 ? (
        <div aria-hidden className="absolute inset-y-0 left-0 flex gap-0.5" style={{ width: `max(${MIN_SEGMENT}, ${width}%)` }}>
          <Plates count={plateCount(width, px)} className="border-line-strong bg-accent-fill" />
        </div>
      ) : null}
    </Barbell>
  );
}

function layout(segments: readonly RaidSegment[], scale: number): Placed[] {
  const out: Placed[] = [];
  for (const [i, seg] of segments.entries()) {
    const prev = out[i - 1];
    out.push({ seg, left: prev ? prev.left + prev.width : 0, width: (seg.kg / scale) * 100, shade: SHADES[i % SHADES.length]!, index: i });
  }
  return out;
}

/** Wide segments get their avatar at their centre; runs of narrow ones share one "+N" chip at the run's centre. */
function placeMarks(placed: readonly Placed[], px: number): Mark[] {
  const marks: Mark[] = [];
  let run: Placed[] = [];
  const flush = () => {
    if (run.length === 0) return;
    const first = run[0]!;
    const last = run[run.length - 1]!;
    const centre = (first.left + last.left + last.width) / 2;
    marks.push(run.length === 1 ? { kind: "avatar", seg: first.seg, centre } : { kind: "group", segs: run.map((r) => r.seg), centre });
    run = [];
  };
  for (const p of placed) {
    if (px === 0 || (p.width / 100) * px >= MIN_AVATAR_PX) {
      flush();
      marks.push({ kind: "avatar", seg: p.seg, centre: p.left + p.width / 2 });
    } else run.push(p);
  }
  flush();
  return marks;
}

function useWidth(el: HTMLElement | null) {
  const [px, setPx] = useState(0);
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setPx(e?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return px;
}
