import { Swords } from "lucide-react";
import type { WrappedResponse, WrappedSquad } from "@calci/shared";
import { TOGETHER_COPY, busiestWeekLine, raidOfYearLine, togetherLine, wrappedMonthName, workoutDaysUnit } from "@/lib/plain";

const tile = "rounded-card bg-surface px-5 py-4";

/**
 * Feature 046: the squad opener. Counts across the runners (members visible on the leaderboard) and the biggest raid
 * with the squad's counted total, as the raid card shows it. No member's own figure is on this card.
 */
export function TogetherCard({ period, squad }: { period: WrappedResponse["period"]; squad: WrappedSquad }) {
  const week = squad.busiestWeek;
  return (
    <div className="flex h-full flex-col justify-center gap-4 px-6 pb-4">
      <div>
        <h2 className="eyebrow">{TOGETHER_COPY.eyebrow}</h2>
        <p className="num text-[7.5rem] text-accent">{squad.workoutDays}</p>
        <p className="font-display text-2xl leading-none font-extrabold uppercase">{TOGETHER_COPY.daysUnit}</p>
        <p className="mt-2 text-sm text-muted">{togetherLine(squad.runners, period.start, period.end)}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {week && period.weeks[week.index] ? (
          <p className={tile}>
            <span className="eyebrow block">{TOGETHER_COPY.busiestWeek}</span>
            <span className="num block text-4xl">{week.days}</span>
            <span className="block text-xs text-muted">
              {workoutDaysUnit(week.days)} · {busiestWeekLine(week.index, period.weeks[week.index]!)}
            </span>
          </p>
        ) : null}
        {squad.busiestMonth ? (
          <p className={tile}>
            <span className="eyebrow block">{TOGETHER_COPY.busiestMonth}</span>
            <span className="num block text-4xl">{squad.busiestMonth.workoutDays}</span>
            <span className="block text-xs text-muted">
              {workoutDaysUnit(squad.busiestMonth.workoutDays)} · {wrappedMonthName(squad.busiestMonth.month)}
            </span>
          </p>
        ) : null}
      </div>
      {squad.biggestRaid ? (
        <p className={`${tile} flex items-center gap-3`}>
          <Swords aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-accent" />
          <span className="min-w-0 flex-1">
            <span className="eyebrow block">{TOGETHER_COPY.biggestRaid}</span>
            <span className="block truncate font-semibold">{squad.biggestRaid.name}</span>
            <span className="block text-sm text-muted">
              {raidOfYearLine(squad.biggestRaid.totalKg, squad.biggestRaid.targetKg)} ·{" "}
              {squad.biggestRaid.cleared ? TOGETHER_COPY.cleared : TOGETHER_COPY.notCleared}
            </span>
          </span>
        </p>
      ) : null}
    </div>
  );
}
