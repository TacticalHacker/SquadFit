import type { WrappedRivalry, WrappedRunner } from "@calci/shared";
import { RACE_COPY, RIVALRY_COPY, rivalryGapLine, rivalrySwapsLine } from "@/lib/plain";
import { RunnerAvatar } from "./runner-avatar";

/** Feature 046: the tightest race of the year between two neighbours in the final standings. */
export function RivalryCard({ rivalry, runners }: { rivalry: WrappedRivalry; runners: readonly WrappedRunner[] }) {
  const a = runners.find((r) => r.userId === rivalry.a);
  const b = runners.find((r) => r.userId === rivalry.b);
  if (!a || !b) return null;
  const name = (r: WrappedRunner) => (r.isYou ? RACE_COPY.you : r.displayName);
  const side = (r: WrappedRunner) => (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
      <RunnerAvatar name={r.displayName} avatarUrl={r.avatarUrl} isYou={r.isYou} size={72} />
      <p className={`max-w-full truncate text-sm font-semibold ${r.isYou ? "text-accent" : ""}`}>{name(r)}</p>
      <p className="num text-5xl">{r.total}</p>
    </div>
  );
  return (
    <div className="flex h-full flex-col justify-center gap-6 px-6 pb-4">
      <div>
        <h2 className="eyebrow">{RIVALRY_COPY.eyebrow}</h2>
        <p className="font-display text-[3rem] leading-none font-extrabold uppercase">{RIVALRY_COPY.title}</p>
      </div>
      <div className="flex items-center gap-3 rounded-card bg-surface px-4 py-6">
        {side(a)}
        <span aria-hidden className="font-display text-2xl font-extrabold text-muted uppercase">
          vs
        </span>
        {side(b)}
      </div>
      <div className="flex flex-col gap-1">
        <p className="font-display text-2xl leading-tight font-extrabold uppercase">{rivalryGapLine(rivalry.gap)}</p>
        <p className="text-sm text-muted">{rivalrySwapsLine(rivalry.swaps, name(a))}</p>
      </div>
    </div>
  );
}
