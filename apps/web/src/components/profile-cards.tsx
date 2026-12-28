import { withVariant, type MemberProfile } from "@calci/shared";
import { INFO, PROFILE_COPY, estMax, kg } from "@/lib/plain";
import { InfoTip } from "./info-tip";

/**
 * Feature 045 (You mockup): the three cards at the top of a profile. Everything comes from the profile response the
 * page already has (feature 011), so nothing new is fetched or shown to anyone.
 */

const dayMonth = (d: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/** The streak in huge ember numbers, the best one, what this week still needs, and a dot per day of the weekly target. */
export function StreakHero({ streak, isYou }: { streak: MemberProfile["streak"]; isYou: boolean }) {
  const needed = Math.max(0, streak.target - streak.weekDays);
  const line =
    streak.currentDays === 0
      ? isYou
        ? streak.endedAtDays
          ? PROFILE_COPY.ended(streak.endedAtDays)
          : PROFILE_COPY.none
        : PROFILE_COPY.weekOf(streak.weekDays, streak.target)
      : [streak.bestDays > 0 ? PROFILE_COPY.best(streak.bestDays) : null, isYou ? (needed > 0 ? PROFILE_COPY.keepGoing(needed) : PROFILE_COPY.weekDone) : `${PROFILE_COPY.weekOf(streak.weekDays, streak.target)}.`]
          .filter(Boolean)
          .join(" ");
  return (
    <section aria-label={PROFILE_COPY.streakTitle} className="flex items-center gap-4 rounded-card bg-ember-soft px-4.5 py-4">
      <span className="num text-[6.5rem] leading-[0.9] font-extrabold text-ember">{streak.currentDays}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="font-display text-2xl leading-none font-extrabold text-ember uppercase">{PROFILE_COPY.streakTitle}</span>
        <span className="text-[0.8125rem] text-ink">{line}</span>
        <span aria-label={PROFILE_COPY.weekOf(streak.weekDays, streak.target)} className="flex gap-1.5 pt-0.5">
          {Array.from({ length: streak.target }, (_, i) => (
            <span key={i} aria-hidden className={`h-2.5 w-6.5 rounded-full border-2 border-ember-fill ${i < streak.weekDays ? "bg-ember-fill" : ""}`} />
          ))}
        </span>
      </span>
    </section>
  );
}

/** One ring: the share of a goal reached, drawn as an arc. */
function Ring({ r, fraction, className }: { r: number; fraction: number; className: string }) {
  const c = 2 * Math.PI * r;
  const on = Math.max(0, Math.min(1, fraction)) * c;
  return (
    <>
      <circle cx="75" cy="75" r={r} className="stroke-line" />
      {on > 0 ? <circle cx="75" cy="75" r={r} className={className} strokeDasharray={`${on.toFixed(1)} ${c.toFixed(1)}`} /> : null}
    </>
  );
}

/**
 * This week's workout days against the weekly target, and, when the member shares steps, the average over the last
 * 7 synced days against their step goal. Protein (in the mockup) isn't on profiles, so it isn't drawn.
 */
export function WeekRings({ profile }: { profile: MemberProfile }) {
  const { week, steps } = profile;
  const recent = (steps?.days ?? []).slice(-7).filter((d) => d.steps !== null);
  const stepsAvg = recent.length ? Math.round(recent.reduce((t, d) => t + (d.steps ?? 0), 0) / recent.length) : null;
  const rings = [
    { fraction: week.target ? week.days / week.target : 0, value: `${week.days} / ${week.target}`, label: PROFILE_COPY.workoutDays, dot: "bg-accent-fill", stroke: "stroke-accent-fill" },
    ...(steps && stepsAvg !== null
      ? [{ fraction: steps.goal ? stepsAvg / steps.goal : 0, value: new Intl.NumberFormat("en").format(stepsAvg), label: PROFILE_COPY.stepsADay(steps.goal), dot: "bg-ember-fill", stroke: "stroke-ember-fill" }]
      : []),
  ];
  const radii = [64, 48];
  return (
    <section aria-label={PROFILE_COPY.thisWeek} className="flex items-center gap-4 rounded-card bg-surface px-4 py-3.5">
      <svg width="120" height="120" viewBox="0 0 150 150" role="img" aria-label={rings.map((r) => `${r.label}: ${r.value}`).join(", ")} className="shrink-0">
        <g transform="rotate(-90 75 75)" fill="none" strokeWidth="12" strokeLinecap="round">
          {rings.map((r, i) => (
            <Ring key={r.label} r={radii[i]!} fraction={r.fraction} className={r.stroke} />
          ))}
        </g>
      </svg>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="text-xs font-bold tracking-wider text-muted uppercase">{PROFILE_COPY.thisWeek}</span>
        {rings.map((r) => (
          <span key={r.label} className="flex items-center gap-2">
            <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${r.dot}`} />
            <span className="flex min-w-0 flex-col">
              <span className="num text-[1.375rem] leading-none font-extrabold">{r.value}</span>
              <span className="text-xs text-muted">{r.label}</span>
            </span>
          </span>
        ))}
      </div>
    </section>
  );
}

/** Every lift's best, most recent first: a PR tag, the lift, the heaviest set and its day; the estimated max under it. */
export function PrList({ prs }: { prs: MemberProfile["prs"] }) {
  const latest = (p: MemberProfile["prs"][number]) => [p.best?.date ?? "", p.bestE1rm?.date ?? ""].sort().at(-1) ?? "";
  const sorted = [...prs].sort((a, b) => latest(b).localeCompare(latest(a)));
  return (
    <section aria-labelledby="pr-heading" className="flex flex-col rounded-card bg-surface px-4 pt-3 pb-1">
      <div className="flex items-center gap-1 pb-1">
        <h2 id="pr-heading" className="text-xs font-bold tracking-wider text-muted uppercase">
          {PROFILE_COPY.prs}
        </h2>
        <span className="-my-3">
          <InfoTip title="Estimated max" text={INFO.estMax} />
        </span>
      </div>
      {sorted.length === 0 ? <p className="border-t border-line py-3 text-sm text-muted">{PROFILE_COPY.noPrs}</p> : null}
      <ul>
        {sorted.map((p) => (
          <li key={`${p.exerciseId}:${p.equipment ?? ""}:${p.oneArm ?? ""}`} className="flex min-h-11 items-center gap-2.5 border-t border-line py-1.5">
            <span className="shrink-0 rounded-sm bg-ember-fill px-1.5 py-0.5 text-[0.6875rem] font-extrabold tracking-wider text-on-ember-fill">PR</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[0.9375rem] font-semibold">{withVariant(p.exerciseName, p)}</span>
              {p.bestE1rm?.e1rm ? <span className="truncate text-xs text-muted">{estMax(p.bestE1rm.e1rm)}</span> : null}
            </span>
            {p.best ? <span className="num shrink-0 text-xl font-extrabold">{`${kg(p.best.weightKg)} × ${p.best.reps}`}</span> : null}
            <span className="w-12 shrink-0 text-right text-xs text-muted">{latest(p) ? dayMonth(latest(p)) : ""}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
