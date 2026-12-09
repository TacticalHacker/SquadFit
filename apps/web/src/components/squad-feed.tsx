import { withVariant } from "@calci/shared";
import Link from "next/link";
import { ChevronDown, Trophy } from "lucide-react";
import type { FeedWorkout, SquadFeedItem } from "@calci/shared";
import { NEW_PB, exercisesCount, feedLine, liftsImproved, minutes, moreRows, sharePrValue, shareRowValue, shortDate } from "@/lib/plain";
import { Avatar } from "./avatar";
import { Reactions } from "./reactions";

/**
 * Feature 026: one session card per member per day (feature 016's day figures, computed on read). The photo shows when
 * the member posted one; the exercises and PRs open on tap.
 */
function WorkoutPost({ w }: { w: FeedWorkout }) {
  const top = w.prs[0];
  const headline = [w.durationMin > 0 ? minutes(w.durationMin) : null, exercisesCount(w.exerciseCount), w.liftsImproved > 0 ? liftsImproved(w.liftsImproved) : null].filter(Boolean).join(" · ");
  return (
    <div className="mt-2 flex flex-col gap-2">
      {w.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived presigned S3 URL; next/image can't optimise it
        <img src={w.photoUrl} alt="Workout photo" className="max-h-80 w-full rounded-md object-cover" />
      ) : null}
      {top ? (
        // The session's best moment leads the card; every PR is still listed when it opens.
        <p className="flex items-start gap-2 text-accent">
          <Trophy aria-hidden size={18} strokeWidth={1.75} className="mt-0.5 shrink-0" />
          <span className="min-w-0">
            <span className="block text-xs font-medium">{NEW_PB}</span>
            <span className="block text-base font-semibold tracking-[-0.01em] text-ink">
              {withVariant(top.name, top)} {sharePrValue(top)}
            </span>
          </span>
        </p>
      ) : null}
      <details className="group rounded-md border border-line bg-paper">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm text-muted">
          <span className="tabular-nums">{headline}</span>
          <ChevronDown aria-hidden size={16} strokeWidth={1.75} className="shrink-0 transition-transform duration-150 group-open:rotate-180" />
        </summary>
        <div className="flex flex-col gap-2 px-3 pb-3">
          <ul className="flex flex-col gap-1 text-sm">
            {w.rows.map((r, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span className="min-w-0 truncate text-ink">{r.name}</span>
                <span className="shrink-0 tabular-nums text-muted">{shareRowValue(r)}</span>
              </li>
            ))}
            {w.moreCount > 0 ? <li className="text-xs text-muted">{moreRows(w.moreCount)}</li> : null}
          </ul>
          {w.prs.length ? (
            <ul aria-label={NEW_PB} className="flex flex-col gap-1 text-sm">
              {w.prs.map((p) => (
                <li key={p.exerciseId} className="flex items-center gap-1.5 text-accent">
                  <Trophy aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
                  <span className="min-w-0 truncate">
                    {NEW_PB} · {withVariant(p.name, p)} {sharePrValue(p)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </details>
    </div>
  );
}

/** Squad activity in plain words, each with 🔥 💪 👑 reactions (feature 010; 013). */
export function SquadFeed({ items }: { items: SquadFeedItem[] }) {
  if (items.length === 0) {
    return <p className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">Nothing yet. Log a workout to get things going.</p>;
  }
  return (
    <ul aria-label="Squad activity" className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface shadow-card">
      {items.map((i) => (
        <li key={i.id} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <Link href={`/squad/${i.member.userId}`} aria-label={`${i.member.displayName}'s profile`} className="shrink-0">
              <Avatar displayName={i.member.displayName} avatarUrl={i.member.avatarUrl} userId={i.member.userId} size={36} />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-ink">
                <Link href={`/squad/${i.member.userId}`} className="font-medium underline-offset-4 hover:underline">
                  {i.member.displayName}
                </Link>
                {feedLine(i)}
              </p>
              <p className="text-xs text-muted">{shortDate(i.date)}</p>
              {i.workout ? <WorkoutPost w={i.workout} /> : null}
            </div>
          </div>
          <div className="flex justify-end pl-12 sm:pl-0">
            <Reactions id={i.id} reactions={i.reactions} canReact={i.canReact} />
          </div>
        </li>
      ))}
    </ul>
  );
}
