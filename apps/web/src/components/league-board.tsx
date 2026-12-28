"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Crown, Minus } from "lucide-react";
import type { LeagueResponse, LeagueRow, SquadMember } from "@calci/shared";
import { LEAGUE_COPY, TITLE_NAME, breakdownItem, endsInLabel, gapLine, leagueWeekLabel, movementLabel, pts } from "@/lib/plain";
import { Avatar } from "./avatar";
import { BottomSheet, SheetClose } from "./bottom-sheet";
import { badgeClass, cardClass, linkClass } from "./form-bits";
import { InfoTip } from "./info-tip";
import { useMemberColors } from "./member-colors";

const OTHER_BARS = ["bg-raid-others-2", "bg-raid-others-1", "bg-raid-others-3"] as const;

type Picked = { member: SquadMember; points: number; breakdown: LeagueRow["breakdown"] };

/**
 * Feature 026: the first section on /squad. One ranked list for this week with movement since yesterday, your gap to
 * the person above, "not started" members grouped unranked, and a tap-for-breakdown sheet (FR-008 – FR-012).
 */
export function LeagueBoard({ data, children }: { data: LeagueResponse; /** The rival line, shown under the ranking. */ children?: ReactNode }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const you = data.you;
  // Points bars: lengths relative to this week's leader. You in lime; everyone else in their own colour (feature 045),
  // or the neutral shades when the page has no roster.
  const top = Math.max(1, ...data.rows.map((r) => r.points));
  const colors = useMemberColors();
  let other = 0;
  const barClass = (m: SquadMember) =>
    m.isYou ? "bg-accent-fill" : (colors.fillClass(m.userId) ?? OTHER_BARS[other++ % OTHER_BARS.length]);
  // Feature 033: your rank and points first, large, with the rival line right under them.
  const hero = !data.viewer.hidden && data.rows.length > 0 ? you.rank : null;
  return (
    <section id="league" aria-labelledby="league-heading" className={`${cardClass} flex flex-col px-3 pt-1 pb-2`}>
      <header className="flex items-center gap-1">
        <div className="flex min-w-0 flex-1 flex-col py-2">
          <h2 id="league-heading" className="font-display text-2xl font-bold">
            {LEAGUE_COPY.heading}
          </h2>
          <p className="text-xs text-muted" suppressHydrationWarning>
            {leagueWeekLabel(data.week.start, data.week.end)} · {endsInLabel(data.week.endsAt, new Date())}
          </p>
        </div>
        <InfoTip title="How points work" text={LEAGUE_COPY.info} />
      </header>

      {data.viewer.hidden ? <p className="pb-2 text-sm text-muted">{LEAGUE_COPY.hidden}</p> : null}

      {hero ? <YourWeek rank={hero} points={you.points} gap={you.gap} /> : null}
      {hero ? children : null}

      {data.rows.length === 0 && data.lastPodium ? (
        <div className="flex flex-col pb-1">
          <p className="pb-1 text-xs font-medium text-muted">{LEAGUE_COPY.lastWeek}</p>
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
        <ol aria-label="This week's ranking" className="divide-y divide-line">
          {data.rows.map((r) => (
            <li key={r.member.userId}>
              <button
                type="button"
                onClick={() => setPicked(r)}
                className={`flex min-h-12 w-full items-center gap-3 rounded-md px-1 py-2 text-left transition-colors duration-150 active:bg-surface-2 active:duration-0 ${r.member.isYou ? "bg-accent-soft" : ""}`}
              >
                <Rank rank={r.rank} />
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <Avatar displayName={r.member.displayName} avatarUrl={r.member.avatarUrl} userId={r.member.userId} size={36} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className={`min-w-0 truncate text-base ${r.member.isYou ? "font-semibold" : "font-medium"} text-ink`}>
                        {r.member.isYou ? `${r.member.displayName} (you)` : r.member.displayName}
                      </span>
                      {r.rank === 1 ? <Crown aria-label="Leading this week" size={16} strokeWidth={1.75} className="shrink-0 text-ember" /> : null}
                      <TitleChips titles={r.titles} />
                    </span>
                    <span aria-hidden className="mt-1 block h-2 overflow-hidden rounded-sm bg-surface-2">
                      <span className={`block h-full rounded-sm ${barClass(r.member)}`} style={{ width: `${Math.max(4, (r.points / top) * 100)}%` }} />
                    </span>
                    {r.member.isYou && you.gap && !hero ? <span className="truncate pt-0.5 text-xs text-muted">{gapLine(you.gap)}</span> : null}
                  </span>
                </span>
                <span className="num shrink-0 text-right text-2xl text-ink">{pts(r.points)}</span>
                <Movement value={r.movement} />
              </button>
            </li>
          ))}
        </ol>
      ) : data.lastPodium ? null : (
        <p className="py-3 text-sm text-muted">{LEAGUE_COPY.noPoints}</p>
      )}

      {hero ? null : children}

      {data.notStarted.length > 0 ? (
        <div className="flex flex-col gap-2 border-t border-line pt-2 pb-1">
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

      <Link href="/squad/league" className={`${linkClass} inline-flex min-h-11 items-center self-start text-sm`}>
        {LEAGUE_COPY.pastWeeks}
      </Link>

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
    <div className="mb-2 flex flex-col gap-2 rounded-lg bg-surface-2 px-3 py-3">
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
  return <span className={`num w-6 shrink-0 text-center text-2xl ${rank === 1 ? "text-ember" : "text-muted"}`}>{rank}</span>;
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
      <span className="flex w-8 shrink-0 justify-end text-faint" title={label}>
        <Minus aria-hidden size={14} strokeWidth={1.75} />
        <span className="sr-only">{label}</span>
      </span>
    );
  const up = value > 0;
  return (
    <span className={`flex w-8 shrink-0 items-center justify-end gap-0.5 text-xs font-semibold tabular-nums ${up ? "text-accent" : "text-muted"}`} title={label}>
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
