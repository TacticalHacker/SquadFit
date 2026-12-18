"use client";

import { buildRace, yourRace, type WrappedResponse, type WrappedRunner } from "@calci/shared";
import {
  RACE_COPY,
  comebackLine,
  hiddenRaceLine,
  ordinal,
  outOfLine,
  raceGapLine,
  soloRaceLine,
  workoutDays,
  workoutDaysUnit,
} from "@/lib/plain";
import { cardClass } from "@/components/form-bits";
import { RunnerAvatar } from "./runner-avatar";

const big = "font-[family-name:var(--font-plex-sans-display)] font-bold";

/** A single big number with what it counts, for the variants without a race place. */
function Headline({ title, value, caption, note }: { title: string; value: string; caption: string; note?: string | undefined }) {
  return (
    <div className="flex h-full flex-col justify-center gap-4 px-6">
      <h2 className="text-sm font-semibold text-muted">{title}</h2>
      <div>
        <p className={`${big} text-[6rem] leading-none text-accent`}>{value}</p>
        <p className="mt-2 text-lg font-semibold">{caption}</p>
      </div>
      {note ? <p className="text-sm text-muted">{note}</p> : null}
    </div>
  );
}

/** Your place each week, 1st at the top. */
function PlaceChart({ places, runners }: { places: readonly number[]; runners: number }) {
  const width = 300;
  const height = 80;
  const x = (i: number) => (places.length > 1 ? 14 + (i * (width - 28)) / (places.length - 1) : width / 2);
  const y = (place: number) => 10 + ((place - 1) * (height - 20)) / Math.max(1, runners - 1);
  const points = places.map((place, i) => `${x(i)},${y(place)}`).join(" ");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${RACE_COPY.placeChart}: ${places.map((p) => ordinal(p)).join(", ")}`}
      className="h-20 w-full"
    >
      <text x={0} y={y(1) + 3} className="fill-muted text-[9px]">
        1
      </text>
      <text x={0} y={y(runners) + 3} className="fill-muted text-[9px]">
        {runners}
      </text>
      <polyline points={points} fill="none" className="stroke-accent" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {places.map((place, i) => (
        <circle key={i} cx={x(i)} cy={y(place)} r={places.length > 20 ? 1.5 : 3} className="fill-accent" />
      ))}
    </svg>
  );
}

/**
 * "Your race": your place, the gap, how your place moved, who led and the comeback. A hidden member, a member with no
 * workout days and a squad of one get their own totals instead. `roastNext` adds the hint for Roast mode.
 */
export function YourRaceCard({ data, roastNext }: { data: WrappedResponse; roastNext: boolean }) {
  const { you, period, race } = data;
  const hint = roastNext ? <p className="text-center text-sm font-semibold text-accent">{RACE_COPY.roastHint} →</p> : null;

  if (you.total === 0) {
    return (
      <div className="flex h-full flex-col justify-center gap-3 px-6">
        <p className={`${big} text-3xl leading-tight`}>{RACE_COPY.noRuns}</p>
      </div>
    );
  }
  if (you.hidden) {
    return (
      <div className="flex h-full flex-col justify-center gap-3 px-6">
        <h2 className="text-sm font-semibold text-muted">{RACE_COPY.yourRace}</h2>
        <p className={`${big} text-2xl leading-tight`}>{hiddenRaceLine(you.total)}</p>
      </div>
    );
  }

  const runners = new Map<string, WrappedRunner>((race?.runners ?? []).map((r) => [r.userId, r]));
  const viewerId = race?.runners.find((r) => r.isYou)?.userId ?? "";
  const replay = race ? buildRace(race.runners.map((r) => ({ userId: r.userId, name: r.displayName, weekly: r.weekly }))) : null;
  const mine = replay ? yourRace(replay, viewerId) : null;
  if (!mine) {
    return (
      <Headline
        title={RACE_COPY.yourRace}
        value={String(you.total)}
        caption={workoutDaysUnit(you.total)}
        note={soloRaceLine(period.weeks.length)}
      />
    );
  }

  const name = (id: string) => runners.get(id)?.displayName ?? "";
  const places = replay!.runners.map((r) => r.place);
  const tied = (place: number) => places.filter((p) => p === place).length > 1;
  const comeback = mine.comeback;
  // Past 14 weeks the avatars get small and wrap, so a whole year still fits.
  const dense = mine.leadersByWeek.length > 14;
  const columns = Math.min(mine.leadersByWeek.length, dense ? 13 : 7);

  return (
    <div className="flex h-full flex-col justify-center gap-3 px-5 pb-2">
      <div>
        <h2 className="text-sm font-semibold text-muted">{RACE_COPY.yourRace}</h2>
        <p className="flex items-end gap-3">
          <span className={`${big} text-[5rem] leading-none text-accent`}>{ordinal(mine.place)}</span>
          <span className="pb-1 text-base leading-tight font-semibold">
            <span className="block text-ink-2">{outOfLine(mine.of, tied(mine.place))}</span>
            <span className="block">{workoutDays(mine.total)}</span>
          </span>
        </p>
        <p className="mt-1 text-sm text-muted">{raceGapLine(mine.gap, name)}</p>
      </div>

      <section className={`${cardClass} p-3`} aria-label={RACE_COPY.placeChart}>
        <h3 className="mb-1 text-xs font-semibold text-muted">{RACE_COPY.placeChart}</h3>
        <PlaceChart places={mine.placeByWeek} runners={mine.of} />
      </section>

      <section aria-label={RACE_COPY.whoLed}>
        <h3 className="mb-1.5 text-xs font-semibold text-muted">{RACE_COPY.whoLed}</h3>
        <ol className="grid gap-1" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {mine.leadersByWeek.map((leaders, i) => (
            <li key={i} className="flex min-w-0 flex-col items-center gap-0.5 rounded-md bg-surface py-1">
              <span className="sr-only">
                W{i + 1}: {leaders.map(name).join(", ") || "—"}
              </span>
              <span aria-hidden className="flex flex-wrap justify-center">
                {leaders.slice(0, dense ? 2 : 3).map((id) => (
                  <span key={id} className="-ml-2 first:ml-0">
                    <RunnerAvatar
                      name={name(id)}
                      avatarUrl={runners.get(id)?.avatarUrl ?? null}
                      isYou={runners.get(id)?.isYou ?? false}
                      size={dense ? 14 : leaders.length > 1 ? 18 : 24}
                    />
                  </span>
                ))}
              </span>
              <span aria-hidden className="text-[10px] text-muted">
                W{i + 1}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {comeback ? (
        <section className={`${cardClass} p-3`}>
          <h3 className="text-xs font-semibold text-muted">{RACE_COPY.comeback}</h3>
          <p className="mt-1 text-sm font-semibold">
            {comebackLine(
              comeback.id === viewerId ? RACE_COPY.you : name(comeback.id),
              comeback.from,
              mine.of,
              comeback.to,
              tied(comeback.to),
            )}
          </p>
        </section>
      ) : null}
      {hint}
    </div>
  );
}
