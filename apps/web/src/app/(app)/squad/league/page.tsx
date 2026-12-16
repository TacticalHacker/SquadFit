import Link from "next/link";
import { Suspense } from "react";
import { LeagueHistorySchema, LeagueWeekResponseSchema } from "@calci/shared";
import { Avatar } from "@/components/avatar";
import { cardClass, linkClass } from "@/components/form-bits";
import { LEAGUE_COPY, breakdownLine, leagueWeekLabel, pts } from "@/lib/plain";
import { apiFetch } from "@/server/api";
import { requireProfile } from "@/server/session";
import { BrandLoader } from "@/components/brand";

export const metadata = { title: "Past weeks · SquadFit" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Feature 026 (FR-017): closed weeks with their winner and your rank; `?week=` shows one week's frozen ranks. */
async function LeagueHistory({ searchParams }: { searchParams: PageProps<"/squad/league">["searchParams"] }) {
  await requireProfile();
  const week = first((await searchParams).week);

  if (week && /^\d{4}-\d{2}-\d{2}$/.test(week)) {
    const data = await apiFetch(`/squad/league?week=${week}`, { schema: LeagueWeekResponseSchema });
    return (
      <div className="flex flex-col gap-4">
        <Link href="/squad/league" className={`${linkClass} self-start text-sm`}>
          {LEAGUE_COPY.pastWeeks}
        </Link>
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">{leagueWeekLabel(data.week.start, data.week.end)}</h1>
        {data.you.points > 0 ? (
          <p className="text-sm text-muted">
            You: {data.you.rank ? `#${data.you.rank} · ` : ""}
            {pts(data.you.points)} · {breakdownLine(data.you.breakdown)}
          </p>
        ) : null}
        {data.rows.length > 0 ? (
          <ol className={`${cardClass} divide-y divide-line px-3`}>
            {data.rows.map((r, i) => (
              <li key={r.member?.userId ?? `former-${i}`} className="flex min-h-12 items-center gap-3 py-2">
                <span className={`w-6 shrink-0 text-center text-sm font-semibold tabular-nums ${r.rank === 1 ? "text-accent" : "text-muted"}`}>{r.rank}</span>
                {r.member ? <Avatar displayName={r.member.displayName} avatarUrl={r.member.avatarUrl} userId={r.member.userId} size={28} /> : null}
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.member ? (r.member.isYou ? `${r.member.displayName} (you)` : r.member.displayName) : LEAGUE_COPY.formerMember}</span>
                <span className="shrink-0 font-semibold tabular-nums">{pts(r.points)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted">{LEAGUE_COPY.noWinner}</p>
        )}
      </div>
    );
  }

  const data = await apiFetch("/squad/league?history=1", { schema: LeagueHistorySchema });
  return (
    <div className="flex flex-col gap-4">
      <Link href="/squad#league" className={`${linkClass} self-start text-sm`}>
        Squad
      </Link>
      <h1 className="text-3xl font-semibold tracking-[-0.02em]">{LEAGUE_COPY.pastWeeks}</h1>
      {data.weeks.length === 0 ? <p className="text-sm text-muted">No weeks have closed yet.</p> : null}
      <ul className={`${cardClass} divide-y divide-line`}>
        {data.weeks.map((w) => (
          <li key={w.weekStart}>
            <Link href={`/squad/league?week=${w.weekStart}`} className="flex min-h-12 items-center gap-3 px-3 py-2 active:bg-surface-2">
              <span className="min-w-0 flex-1 text-sm">
                <span className="block font-medium text-ink">{leagueWeekLabel(w.weekStart, addDays(w.weekStart, 6))}</span>
                <span className="block text-xs text-muted">
                  {w.noWinner ? LEAGUE_COPY.noWinner : w.champion ? `Winner: ${w.champion.isYou ? "you" : w.champion.displayName}` : `Winner: ${LEAGUE_COPY.formerMember}`}
                </span>
              </span>
              {w.yourRank ? <span className="shrink-0 text-sm tabular-nums text-muted">You #{w.yourRank}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function LeagueHistoryPage(props: PageProps<"/squad/league">) {
  return (
    <Suspense fallback={<BrandLoader />}>
      <LeagueHistory searchParams={props.searchParams} />
    </Suspense>
  );
}
