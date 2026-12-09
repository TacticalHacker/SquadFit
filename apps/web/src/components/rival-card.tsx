import Link from "next/link";
import type { LeagueResponse } from "@calci/shared";
import { LEAGUE_COPY, catchLine, leadLine, rivalPathLine } from "@/lib/plain";
import { Avatar } from "./avatar";
import { cardClass } from "./form-bits";

/**
 * Feature 026 (FR-019 – FR-021): the member directly above and what still closes the gap this week, the closest one
 * behind when you're #1, or the join line before you've scored. Hidden when the squad has fewer than 3 scorers.
 */
export function RivalCard({ data, embedded = false }: { data: LeagueResponse; /** Inside the league card (squad page): a tinted box, no card of its own. */ embedded?: boolean }) {
  const box = embedded ? "rounded-lg bg-accent-soft" : cardClass;
  if (data.viewer.hidden) return null;
  if (data.joinPrompt) return <p className={`${box} px-4 py-3 text-sm text-ink`}>{LEAGUE_COPY.joinRival}</p>;
  const r = data.rival;
  if (!r) return null;
  return (
    <section aria-label="Your rival" className={`${box} ${embedded ? "my-1" : ""} flex items-center gap-3 px-4 py-3`}>
      <Link href={`/squad/${r.member.userId}`} aria-label={r.member.displayName} className="flex min-h-11 items-center">
        <Avatar displayName={r.member.displayName} avatarUrl={r.member.avatarUrl} userId={r.member.userId} size={36} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        {r.mode === "catch" ? (
          <>
            <p className="text-xs font-semibold uppercase tracking-wide text-accent">{catchLine(r.member.displayName, r.gap)}</p>
            <p className="text-sm text-ink">{r.path ? rivalPathLine(r.path) : LEAGUE_COPY.outOfReach}</p>
          </>
        ) : (
          <p className="text-sm text-ink">{leadLine(r.member.displayName, r.gap)}</p>
        )}
      </div>
    </section>
  );
}
