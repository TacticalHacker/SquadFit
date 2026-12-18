"use client";

import { useEffect, useState } from "react";
import { Crown, Pause, Play, RotateCcw } from "lucide-react";
import { buildRace, raceCaptions, raceLanes, type WrappedResponse, type WrappedRunner } from "@calci/shared";
import { RACE_COPY, ordinal, raceCaptionLine, weekChipLine, workoutDays } from "@/lib/plain";
import { iconButtonClass } from "@/components/form-bits";
import { RunnerAvatar } from "./runner-avatar";

/** 1.2 s for the move, then 1.3 s to read the caption. */
const STEP_MS = 2500;
const MOVE = "transition-transform duration-[1200ms] ease-in-out motion-reduce:transition-none";
const GRID_EVERY = 5;

/**
 * The ghost race: one lane per runner, replayed week by week from the server's weekly counts with the same shared
 * rules it used for places and totals. Pause, scrub and replay; with reduced motion each week is a still frame.
 */
export function RaceCard({ period, race }: { period: WrappedResponse["period"]; race: NonNullable<WrappedResponse["race"]> }) {
  const viewerId = race.runners.find((r) => r.isYou)?.userId ?? "";
  const byId = new Map<string, WrappedRunner>(race.runners.map((r) => [r.userId, r]));
  const replay = buildRace(race.runners.map((r) => ({ userId: r.userId, name: r.displayName, weekly: r.weekly })));
  const captions = raceCaptions(replay, viewerId);
  const lanes = raceLanes(replay, viewerId);

  const last = replay.weeks.length - 1;
  // -1 is the start line, so the first week moves too.
  const [week, setWeek] = useState(-1);
  const [playing, setPlaying] = useState(true);
  const running = playing && week < last;
  useEffect(() => {
    if (!running) return;
    const id = setTimeout(() => setWeek((w) => w + 1), week < 0 ? 100 : STEP_MS);
    return () => clearTimeout(id);
  }, [running, week]);

  const shown = Math.max(0, week);
  const final = week === last;
  const current = replay.weeks[week];
  const previous = replay.weeks[week - 1];
  const name = (id: string) => byId.get(id)?.displayName ?? "";
  const youTied = race.runners.filter((r) => r.place === byId.get(viewerId)?.place).length > 1;

  // Crowded races drop the number under each avatar and put it beside the name instead, so 8 lanes still fit.
  const compact = lanes.ids.length > 6;
  const size = compact ? 24 : 30;
  const fraction = (days: number) => (lanes.scaleMax > 0 ? days / lanes.scaleMax : 0);
  /** The centre of a runner (or gridline) at `days`, as a CSS length inside the lanes. */
  const centre = (days: number) => `calc(${size / 2}px + ${fraction(days)} * (100cqw - ${size}px))`;
  const offset = (days: number) => `translateX(calc(${fraction(days)} * (100cqw - ${size}px)))`;
  const ticks = Array.from({ length: Math.floor(lanes.scaleMax / GRID_EVERY) + 1 }, (_, i) => i * GRID_EVERY);

  return (
    <div className="flex h-full flex-col gap-2 px-4 pb-2">
      <div>
        <h2 className="font-[family-name:var(--font-plex-sans-display)] text-2xl font-bold">
          {final ? RACE_COPY.finalTitle : RACE_COPY.title}
        </h2>
        <p className="text-sm text-muted">{RACE_COPY.subtitle}</p>
        <p className="mt-2 inline-block rounded-full border border-accent bg-accent-soft px-3 py-0.5 text-xs font-semibold text-accent">
          {weekChipLine(shown, period.weeks[shown]!)}
        </p>
      </div>

      <div aria-hidden className="flex min-h-0 flex-1 flex-col [container-type:inline-size]">
        <div className="relative flex min-h-0 flex-1 flex-col">
          {ticks.map((days) => (
            <span key={days} className="absolute inset-y-0 border-l border-dashed border-line" style={{ left: centre(days) }} />
          ))}
          <span className="absolute inset-y-0 border-l-2 border-dashed border-muted" style={{ left: centre(lanes.scaleMax) }} />

          {lanes.ids.map((id) => {
            const runner = byId.get(id)!;
            const total = current?.totals[id] ?? 0;
            const before = previous?.totals[id] ?? 0;
            const leads = current?.leaders.includes(id) ?? false;
            const label = runner.isYou
              ? `${RACE_COPY.you}${lanes.viewerPlace ? ` · ${ordinal(lanes.viewerPlace)}` : ""}`
              : runner.displayName;
            return (
              <div key={id} className="flex min-h-0 flex-1 flex-col justify-center">
                {/* Name and total sit on paper, or the gridlines and finish line would run through them. */}
                <p className={`relative w-fit max-w-full truncate bg-paper pr-1 text-[11px] leading-3 ${runner.isYou ? "font-semibold text-accent" : "text-muted"}`}>
                  {compact ? `${label} · ${total}` : label}
                </p>
                <div className="relative" style={{ height: size, marginBottom: compact ? 0 : 12 }}>
                  <span
                    className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-surface-2"
                    style={{ left: size / 2, width: `calc(100cqw - ${size}px)` }}
                  />
                  <span
                    className={`absolute top-1/2 h-1 origin-left -translate-y-1/2 rounded-full ${MOVE} ${runner.isYou ? "bg-accent-fill" : "bg-line-strong"}`}
                    style={{ left: size / 2, width: `calc(100cqw - ${size}px)`, transform: `scaleX(${fraction(total)})` }}
                  />
                  {week >= 0 && !final ? (
                    <span
                      className="absolute top-0 left-0 rounded-full border border-dashed border-muted"
                      style={{ width: size, height: size, transform: offset(before) }}
                    />
                  ) : null}
                  <span className={`absolute top-0 left-0 ${MOVE}`} style={{ transform: offset(total) }}>
                    {leads ? (
                      <Crown size={14} strokeWidth={1.75} className="absolute top-1/2 left-full ml-px -translate-y-1/2 text-accent" />
                    ) : null}
                    <RunnerAvatar name={runner.displayName} avatarUrl={runner.avatarUrl} isYou={runner.isYou} size={size} />
                    {compact ? null : (
                      <span
                        className={`absolute top-full left-1/2 -translate-x-1/2 bg-paper px-0.5 text-[11px] leading-3 font-semibold ${runner.isYou ? "text-accent" : "text-ink-2"}`}
                      >
                        {total}
                      </span>
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        <div className="relative h-4 text-[10px] text-muted">
          {ticks.map((days) => (
            <span key={days} className="absolute -translate-x-1/2" style={{ left: centre(days) }}>
              {days}
            </span>
          ))}
        </div>
      </div>

      <ol className="sr-only" aria-label={RACE_COPY.standings}>
        {replay.runners.map((r) => (
          <li key={r.userId}>
            {ordinal(r.place)}: {r.userId === viewerId ? RACE_COPY.you : name(r.userId)}, {workoutDays(r.total)}
          </li>
        ))}
      </ol>

      <p aria-live="polite" className="min-h-[3.25rem] rounded-lg bg-surface px-3 py-2 text-sm font-semibold">
        {captions[shown] ? raceCaptionLine(captions[shown]!, name, viewerId, youTied) : null}
      </p>
      <p className={`text-[11px] text-muted ${final ? "invisible" : ""}`}>{RACE_COPY.ringLegend}</p>

      <div className="flex items-center gap-3">
        <button
          type="button"
          className={`${iconButtonClass} rounded-full`}
          aria-label={final ? RACE_COPY.replay : playing ? RACE_COPY.pause : RACE_COPY.play}
          onClick={() => {
            if (final) {
              setWeek(-1);
              setPlaying(true);
            } else setPlaying(!playing);
          }}
        >
          {final ? (
            <RotateCcw aria-hidden size={18} strokeWidth={1.75} />
          ) : playing ? (
            <Pause aria-hidden size={18} strokeWidth={1.75} />
          ) : (
            <Play aria-hidden size={18} strokeWidth={1.75} />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <input
            type="range"
            min={0}
            max={Math.max(0, last)}
            value={shown}
            aria-label={RACE_COPY.scrubber}
            aria-valuetext={weekChipLine(shown, period.weeks[shown]!)}
            onChange={(e) => {
              setPlaying(false);
              setWeek(Number(e.target.value));
            }}
            className="h-11 w-full accent-accent-fill"
          />
          <div aria-hidden className="flex justify-between text-[10px] text-muted">
            {replay.weeks.filter((w) => replay.weeks.length <= 8 || w.index === 0 || w.index === last).map((w) => (
              <span key={w.index} className={w.index === shown ? "font-semibold text-ink" : ""}>
                W{w.index + 1}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
