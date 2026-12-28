"use client";

import { DAILY_GOAL_MINUTES } from "@calci/shared";
import { CloudOff, Plus } from "lucide-react";
import type { TodayPlan, TodayRow } from "@/lib/today-plan";
import { SYNC_COPY, TODAY_COPY, todayRowDetail } from "@/lib/plain";

/**
 * Feature 045 (Workouts mockup): the day's own card ("Today's plan" in the mockup; the app has no plans, so it lists
 * what was logged or drafted), the big lime button that carries on with the exercise in progress, and three stat
 * tiles. Everything comes from the gym view and this phone's drafts; nothing new is fetched.
 */

export function TodayCard({
  plan,
  isToday,
  minutes,
  onOpen,
}: {
  plan: TodayPlan;
  isToday: boolean;
  /** The day's total minutes (gym and activities), from the server. */
  minutes: number;
  onOpen: (exerciseId: string) => void;
}) {
  const rows = plan.rows();
  const resumeId = plan.resume()?.exerciseId ?? null;
  return (
    <section aria-label={TODAY_COPY.title(isToday)} className="flex flex-col rounded-card bg-surface px-4 pt-3.5 pb-1">
      <div className="flex items-baseline justify-between gap-2 pb-1.5">
        <h2 className="text-[0.9375rem] font-bold">{TODAY_COPY.title(isToday)}</h2>
        <span className="truncate text-[0.8125rem] text-muted">{TODAY_COPY.count(rows.length, minutes)}</span>
      </div>
      <ul>
        {rows.map((r) => (
          <li key={r.exerciseId} className="border-t border-line">
            <button
              type="button"
              onClick={() => onOpen(r.exerciseId)}
              className="-mx-2 flex min-h-[3.125rem] w-[calc(100%+1rem)] touch-manipulation items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors duration-150 active:bg-press active:duration-0"
            >
              <span aria-hidden className={`size-2 shrink-0 rounded-full ${dotClass(r, resumeId)}`} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[0.9375rem] font-semibold">{r.name}</span>
                <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
                  {r.unsent ? (
                    <span className="inline-flex shrink-0 items-center gap-1 font-medium text-warning">
                      <CloudOff aria-hidden size={12} strokeWidth={1.75} />
                      {SYNC_COPY.notSent}
                    </span>
                  ) : null}
                  <span className="truncate">{todayRowDetail(r)}</span>
                </span>
              </span>
              <span className={`num shrink-0 text-[1.375rem] font-bold ${r.exerciseId === resumeId ? "text-ink" : "text-muted"}`}>
                {r.kind === "cardio" ? (r.done ? "✓" : "–") : `${r.done}/${r.total}`}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Lime for the exercise in progress, chalk once every set is logged, grey for the rest. */
function dotClass(r: TodayRow, resumeId: string | null): string {
  if (r.exerciseId === resumeId) return "bg-accent-fill";
  return r.done > 0 && r.done === r.total ? "bg-success" : "bg-line-strong";
}

/** The mockup's big lime button: "LOG SET 3 · BENCH PRESS", with last time's set under it. Opens that exercise's logger. */
export function ResumeButton({ row, onOpen }: { row: TodayRow; onOpen: (exerciseId: string) => void }) {
  if (row.nextSet === null) return null;
  const sub = row.last ? TODAY_COPY.lastTime(row.last.weightKg, row.last.reps) : row.next ? TODAY_COPY.upNext(row.next.weightKg, row.next.reps) : null;
  return (
    <button
      type="button"
      onClick={() => onOpen(row.exerciseId)}
      className="flex min-h-16 w-full touch-manipulation items-center justify-between gap-3 rounded-card bg-accent-fill px-5 text-left text-on-accent-fill transition-colors duration-150 active:bg-accent-fill-hover active:duration-0"
    >
      <span className="flex min-w-0 flex-col gap-px">
        <span className="truncate font-display text-2xl leading-none font-extrabold tracking-wide uppercase">{TODAY_COPY.resume(row.nextSet, row.name)}</span>
        {sub ? <span className="truncate text-xs font-semibold">{sub}</span> : null}
      </span>
      <Plus aria-hidden size={28} strokeWidth={2.5} className="shrink-0" />
    </button>
  );
}

/** Three tiles: time toward the daily goal, sets logged out of all of today's sets, and calories burned. */
export function DayStats({ minutes, calories, sets }: { minutes: number; calories: number; sets: { done: number; total: number } }) {
  const tiles = [
    { label: TODAY_COPY.time, value: String(minutes), unit: "min", fraction: Math.min(1, minutes / DAILY_GOAL_MINUTES) },
    { label: TODAY_COPY.sets, value: String(sets.done), unit: `/ ${sets.total}`, fraction: sets.total ? sets.done / sets.total : 0 },
    { label: TODAY_COPY.burned, value: new Intl.NumberFormat("en").format(calories), unit: "kcal", fraction: null },
  ];
  return (
    <ul className="grid grid-cols-3 gap-2">
      {tiles.map((t) => (
        <li key={t.label} className="flex min-w-0 flex-col gap-1.5 rounded-lg bg-surface p-3">
          <span className="truncate text-xs font-semibold text-muted">{t.label}</span>
          <span className="flex min-w-0 items-baseline gap-1">
            <span className="num text-[1.75rem] leading-none font-extrabold">{t.value}</span>
            <span className="truncate text-xs text-muted">{t.unit}</span>
          </span>
          {/* Burned has nothing to fill toward, so its track stays empty to keep the tiles the same height. */}
          <span aria-hidden className={`block h-1 rounded-full ${t.fraction === null ? "" : "bg-line"}`}>
            {t.fraction === null ? null : <span className="block h-1 rounded-full bg-ink" style={{ width: `${Math.round(t.fraction * 100)}%` }} />}
          </span>
        </li>
      ))}
    </ul>
  );
}
