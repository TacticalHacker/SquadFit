import Link from "next/link";
import { Swords } from "lucide-react";
import type { WrappedNextRaid } from "@calci/shared";
import { buttonClass } from "@/components/form-bits";
import { NEXT_RAID_COPY, nextRaidLine } from "@/lib/plain";

/**
 * Feature 046: the last card. The raid live now or coming up next, or, for an admin when none is planned, a way to
 * plan one. Members get no card when there's nothing to show.
 */
export function NextRaidCard({ raid, canPlan }: { raid: WrappedNextRaid | null; canPlan: boolean }) {
  return (
    <div className="flex h-full flex-col gap-4 px-6 pb-4">
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-4">
        <h2 className="eyebrow">{NEXT_RAID_COPY.eyebrow}</h2>
        <Swords aria-hidden size={56} strokeWidth={1.5} className="text-accent" />
        {raid ? (
          <>
            <p className="self-start rounded-full border border-accent bg-accent-soft px-3 py-0.5 text-xs font-semibold text-accent uppercase">
              {raid.live ? NEXT_RAID_COPY.live : NEXT_RAID_COPY.scheduled}
            </p>
            <p className="font-display text-[3rem] leading-[0.95] font-extrabold uppercase">{raid.name}</p>
            <p className="text-ink-2">{nextRaidLine(raid.startsAt, raid.endsAt, raid.targetKg)}</p>
          </>
        ) : (
          <>
            <p className="font-display text-[3rem] leading-[0.95] font-extrabold uppercase">{NEXT_RAID_COPY.planTitle}</p>
            <p className="text-ink-2">{NEXT_RAID_COPY.planBody}</p>
          </>
        )}
      </div>
      {raid ? (
        <Link href="/squad#raid" className={buttonClass}>
          {NEXT_RAID_COPY.open}
        </Link>
      ) : canPlan ? (
        <Link href="/squad/raids/new" className={buttonClass}>
          {NEXT_RAID_COPY.plan}
        </Link>
      ) : null}
    </div>
  );
}
