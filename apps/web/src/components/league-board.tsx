"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Crown, Flame, Minus } from "lucide-react";
import type { LeagueResponse, LeagueRow, SquadMember } from "@calci/shared";
import { LEAGUE_COPY, SQUAD_PAGE_COPY, TITLE_NAME, breakdownItem, endsInLabel, gapLine, leagueWeekLabel, movementLabel, pts } from "@/lib/plain";
import { Avatar } from "./avatar";
import { BottomSheet, SheetClose } from "./bottom-sheet";
import { badgeClass, linkClass } from "./form-bits";
import { InfoTip } from "./info-tip";

type Picked = { member: SquadMember; points: number; breakdown: LeagueRow["breakdown"] };

/**
 * Feature 026: the league on /squad. One ranked list for this week with movement since yesterday, your gap to the
 * person above, "not started" members grouped unranked, and a tap-for-breakdown sheet (FR-008 – FR-012).
 *
 * Feature 045 (Squad mockup): a "Leaderboard · Streak · Points" heading over one card of 56 px rows (rank, the
 * friend's colour, name and workout days, streak, points); your row is outlined in lime. The mockup's volume column is
 * points here: the league never ranks kg (constitution VI). Your week and the rival line follow the list.
 */
export function LeagueBoard({
  data,
  streaks = {},
  children,
}: {
  data: LeagueResponse;
  /** Each visible member's current streak in workout days (from the squad pulse), by user id. */
  streaks?: Readonly<Record<string, number>>;
  /** The rival line, shown under your week. */
  children?: ReactNode;
}) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const you = data.you;
  const hero = !data.viewer.hidden && data.rows.length > 0 ? you.rank : null;
  return (
    <section id="league" aria-labelledby="league-heading" className="flex scroll-mt-20 flex-col gap-1.5">
      <div className="flex items-center gap-2.5 pr-3 pl-3 text-[0.6875rem] font-bold tracking-wider text-muted uppercase">
        <h2 id="league-heading" className="flex min-w-0 flex-1 items-center gap-1">
          {SQUAD_PAGE_COPY.leaderboard}
          <span className="-my-3 normal-case">
            <InfoTip title="How points work" text={LEAGUE_COPY.info} />
          </span>
        </h2>
        <span className="w-13 text-right">{SQUAD_PAGE_COPY.streak}</span>
        <span className="w-14 text-right">{SQUAD_PAGE_COPY.points}</span>
      </div>

      <div className="flex flex-col gap-0.5 rounded-card bg-surface p-1.5">
        {data.viewer.hidden ? <p className="px-2 py-2 text-sm text-muted">{LEAGUE_COPY.hidden}</p> : null}

        {data.rows.length === 0 && data.lastPodium ? (
          <div className="flex flex-col px-2 pb-1">
            <p className="py-1 text-xs font-medium text-muted">{LEAGUE_COPY.lastWeek}</p>
            <ol className="divide-y divide-line">
              {data.lastPodium.rows.map((r) => (
                <li key={r.member.userId} className="flex min-h-12 items-center gap-3 py-2">
                  <Rank rank={r.rank} />
                  <Name member={r.member} />
                  <span className="shrink-0 text-base font-semibold tabular-nums">{pts(r.points)}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        {data.rows.length > 0 ? (
          <ol aria-label="This week's ranking" className="flex flex-col gap-0.5">
            {data.rows.map((r) => {
              const days = r.breakdown.find((b) => b.type === "workout_day")?.count ?? 0;
              const streak = streaks[r.member.userId] ?? 0;
              return (
                <li key={r.member.userId}>
                  <button
                    type="button"
                    onClick={() => setPicked(r)}
                    className={`flex min-h-14 w-full touch-manipulation items-center gap-2.5 rounded-lg border-2 px-2 text-left transition-colors duration-150 active:bg-press active:duration-0 ${
                      r.member.isYou ? "border-accent-fill bg-surface-2" : "border-transparent"
                    }`}
                  >
                    <Rank rank={r.rank} />
                    <Avatar displayName={r.member.displayName} avatarUrl={r.member.avatarUrl} userId={r.member.userId} size={36} />
                    <span className="flex min-w-0 flex-1 flex-col gap-px">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="min-w-0 truncate text-[0.9375rem] font-bold text-ink">{r.member.isYou ? "You" : r.member.displayName}</span>
                        {r.rank === 1 ? <Crown aria-label="Leading this week" size={15} strokeWidth={1.75} className="shrink-0 text-ember" /> : null}
                        <TitleChips titles={r.titles} />
                      </span>
                      <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
                        <span className="truncate">{SQUAD_PAGE_COPY.workoutDays(days)}</span>
                        <Movement value={r.movement} />
                      </span>
                    </span>
                    <span className={`flex w-13 shrink-0 items-center justify-end gap-0.5 ${streak > 0 ? "text-ember" : "text-muted"}`}>
                      {streak > 0 ? <Flame aria-hidden size={15} strokeWidth={2.2} /> : null}
                      <span className="num text-xl font-extrabold">{streak > 0 ? streak : "–"}</span>
                      <span className="sr-only">{streak > 0 ? `${streak}-day streak` : "no streak"}</span>
                    </span>
                    <span className="w-14 shrink-0 text-right">
                      <span className="num text-xl font-bold text-ink">{r.points}</span>
                      <span className="text-[0.6875rem] text-muted"> pts</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        ) : data.lastPodium ? null : (
          <p className="px-2 py-3 text-sm text-muted">{LEAGUE_COPY.noPoints}</p>
        )}

        {data.notStarted.length > 0 ? (
          <div className="flex flex-col gap-1 border-t border-line px-2 pt-2 pb-1">
            <p className="text-xs font-medium text-muted">{LEAGUE_COPY.notStarted}</p>
            <ul className="flex flex-wrap gap-2">
              {data.notStarted.map((m) => (
                <li key={m.userId}>
                  <Link href={`/squad/${m.userId}`} aria-label={m.displayName} className="flex min-h-11 items-center">
                    <Avatar displayName={m.displayName} avatarUrl={m.avatarUrl} userId={m.userId} size={28} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <p className="px-3 text-xs text-muted" suppressHydrationWarning>
        {leagueWeekLabel(data.week.start, data.week.end)} · {endsInLabel(data.week.endsAt, new Date())}
      </p>

      {hero ? <YourWeek rank={hero} points={you.points} gap={you.gap} /> : null}
      {children}

      <BottomSheet
        open={picked !== null}
        onClose={() => setPicked(null)}
        label={LEAGUE_COPY.breakdownTitle}
        header={
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{picked ? `${picked.member.displayName} · ${pts(picked.points)}` : ""}</h2>
            <SheetClose />
          </div>
        }
      >
        {picked ? (
          <div className="flex flex-col gap-3 pb-4">
            <ul className="divide-y divide-line">
              {picked.breakdown.map((b) => (
                <li key={b.type} className="flex min-h-11 items-center justify-between gap-3 text-base">
                  <span className="text-ink">{breakdownItem(b)}</span>
                  <span className="font-semibold tabular-nums">{pts(b.points)}</span>
                </li>
              ))}
            </ul>
            <Link href={`/squad/${picked.member.userId}`} className={`${linkClass} self-start text-sm`}>
              See profile
            </Link>
          </div>
        ) : null}
      </BottomSheet>
    </section>
  );
}

/**
 * Feature 033: "#3 · 45 pts" in large type, and how close the member above is: the bar fills with your share of
 * their points, so a full bar means you've caught them.
 */
function YourWeek({ rank, points, gap }: { rank: number; points: number; gap: LeagueResponse["you"]["gap"] }) {
  const behind = gap?.direction === "behind" ? gap : null;
  const fill = behind ? Math.round((points / Math.max(1, points + behind.points)) * 100) : 100;
  return (
    <div className="flex flex-col gap-2 rounded-card bg-surface px-4 py-3.5">
      <p className="eyebrow text-accent">{LEAGUE_COPY.yourWeek}</p>
      <p className="flex items-baseline gap-2">
        <span className="num text-5xl text-ink">#{rank}</span>
        <span className="num text-2xl text-ink">{pts(points)}</span>
      </p>
      {gap ? (
        <>
          {behind ? (
            <span aria-hidden className="block h-2 overflow-hidden rounded-sm bg-surface">
              <span className="block h-full rounded-sm bg-accent-fill" style={{ width: `${Math.max(4, fill)}%` }} />
            </span>
          ) : null}
          <p className="text-sm text-ink-2">{gapLine(gap)}</p>
        </>
      ) : null}
    </div>
  );
}

function Rank({ rank }: { rank: number }) {
  // Feature 045: the leader's rank is ember (a win, like a PR); the others stay muted.
  return <span className={`num w-5 shrink-0 text-center text-[1.375rem] font-extrabold ${rank === 1 ? "text-ember" : "text-muted"}`}>{rank}</span>;
}

function Name({ member }: { member: SquadMember }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <Avatar displayName={member.displayName} avatarUrl={member.avatarUrl} userId={member.userId} size={32} />
      <span className="min-w-0 truncate text-sm font-medium text-ink">{member.isYou ? `${member.displayName} (you)` : member.displayName}</span>
    </span>
  );
}

/** ▲N in the accent ink, ▼N muted, — when unchanged or new today. */
function Movement({ value }: { value: number | null }) {
  const label = movementLabel(value);
  if (value === null || value === 0)
    return (
      <span className="flex shrink-0 text-faint" title={label}>
        <Minus aria-hidden size={14} strokeWidth={1.75} />
        <span className="sr-only">{label}</span>
      </span>
    );
  const up = value > 0;
  return (
    <span className={`flex shrink-0 items-center gap-0.5 text-xs font-semibold tabular-nums ${up ? "text-accent" : "text-muted"}`} title={label}>
      {up ? <ArrowUp aria-hidden size={12} strokeWidth={1.75} /> : <ArrowDown aria-hidden size={12} strokeWidth={1.75} />}
      <span aria-hidden>{Math.abs(value)}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Feature 026: monthly title chips, the first 2 then "+N" (FR-029). */
export function TitleChips({ titles }: { titles: readonly LeagueRow["titles"][number][] }) {
  if (titles.length === 0) return null;
  return (
    <span className="flex shrink-0 items-center gap-1">
      {titles.slice(0, 2).map((t) => (
        <span key={t} className={`${badgeClass} whitespace-nowrap`}>
          {TITLE_NAME[t]}
        </span>
      ))}
      {titles.length > 2 ? <span className={badgeClass}>+{titles.length - 2}</span> : null}
    </span>
  );
}
