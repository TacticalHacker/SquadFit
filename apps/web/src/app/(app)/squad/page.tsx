import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { LeagueResponseSchema, ProgramCardResponseSchema, RaidCardResponseSchema, SquadFeedSchema, SquadPulseSchema, WeightViewSchema, localDate } from "@calci/shared";
import { BodyweightSquadCard } from "@/components/bodyweight-squad-card";
import { linkClass, noticeWarnClass } from "@/components/form-bits";
import { LeagueBoard } from "@/components/league-board";
import { RosterColorsProvider } from "@/components/member-colors";
import { NutritionCard } from "@/components/nutrition-card";
import { ProgramCard } from "@/components/program-card";
import { RaidCard } from "@/components/raid-card";
import { RivalCard } from "@/components/rival-card";
import { SquadFeed } from "@/components/squad-feed";
import { SquadToday } from "@/components/squad-today";
import { SquadGoal } from "@/components/squad-goal";
import { SegmentLinks } from "@/components/segment-links";
import { SQUAD_PAGE_COPY } from "@/lib/plain";
import { TargetsPrompt } from "@/components/targets-prompt";
import { TitleRace } from "@/components/title-race";
import { WrappedCard } from "@/components/wrapped/wrapped-card";
import { apiFetch } from "@/server/api";
import { requireProfile } from "@/server/session";
import { BrandLoader } from "@/components/brand";

export const metadata = { title: "Squad · SquadFit" };

/**
 * Feature 045 (Squad mockup): the heading, This week | Past weeks, the live raid as the squad goal, the leaderboard
 * (with your week and the rival line), the latest feed; then who trained today, Program, the full Raid card, your
 * own bodyweight card (only you see it) and the Title race. One-time prompts and the hidden notice stay above the
 * league, and the Wrapped card stays first after the heading.
 */
async function SquadContent() {
  const { username, profile } = await requireProfile();

  const [league, feed, raid, weight, program, pulse] = await Promise.all([
    apiFetch("/squad/league", { schema: LeagueResponseSchema }),
    // The feed is secondary: a failed fetch must not take the league down.
    apiFetch("/squad/feed?limit=5", { schema: SquadFeedSchema }).catch(() => null),
    // Feature 021: the raid card in one request; a failure just hides it.
    apiFetch("/squad/raid", { schema: RaidCardResponseSchema }).catch(() => null),
    // Feature 017: own weight card; optional, a failure hides it.
    apiFetch("/me/weight?range=M", { schema: WeightViewSchema }).catch(() => null),
    // Feature 027: the live/upcoming program card; a failure just hides it.
    apiFetch("/squad/program", { schema: ProgramCardResponseSchema }).catch(() => null),
    // Who trained today (the Workouts strip's data); a failure just hides the section.
    apiFetch("/squad/pulse", { schema: SquadPulseSchema }).catch(() => null),
  ]);

  return (
    <div className="flex flex-col gap-4">
      {/* Feature 045 (Squad mockup): how many are in the squad over a big condensed heading. */}
      <header className="flex flex-col gap-0.5">
        {pulse ? <p className="text-[0.8125rem] font-semibold tracking-wider text-muted uppercase">{SQUAD_PAGE_COPY.eyebrow(pulse.members.length)}</p> : null}
        <h1 className="font-display text-[2.625rem] leading-none font-extrabold uppercase">{SQUAD_PAGE_COPY.heading}</h1>
      </header>
      {pulse?.wrappedOpen ? <WrappedCard username={username} /> : null}
      {/* Feature 045: each friend's colour on the rest of the page (avatar rings, league bars, raid bar). The roster is
          the pulse's members, who are all visible on the leaderboard; without it everything keeps the neutral shades. */}
      <RosterColorsProvider roster={pulse?.members.map((m) => m.userId) ?? []}>
        {league.viewer.targetsPrompt ? <TargetsPrompt calories={profile.dailyCalorieTarget} protein={profile.dailyProteinTarget} /> : null}
        {league.viewer.nutritionPrompt ? <NutritionCard /> : null}
        {league.viewer.hidden ? (
          <p className={noticeWarnClass}>
            You&apos;re hidden from the squad, so others can&apos;t see you. Change it in{" "}
            <Link href="/settings#squad" className={linkClass}>
              Settings
            </Link>
            .
          </p>
        ) : null}

        <SegmentLinks
          label="League week"
          options={[
            { label: SQUAD_PAGE_COPY.thisWeek, href: "/squad", current: true },
            { label: SQUAD_PAGE_COPY.pastWeeks, href: "/squad/league", current: false },
          ]}
        />
        {raid?.card?.status === "live" ? <SquadGoal card={raid.card} /> : null}
        <LeagueBoard data={league} streaks={Object.fromEntries((pulse?.members ?? []).map((m) => [m.userId, m.streakDays]))}>
          <RivalCard data={league} embedded />
        </LeagueBoard>

        <section aria-labelledby="activity-heading" className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="activity-heading" className="px-3 text-[0.6875rem] font-bold tracking-wider text-muted uppercase">
              Latest
            </h2>
            <Link href="/squad/feed" className={`${linkClass} text-sm`}>
              See all
            </Link>
          </div>
          {feed ? <SquadFeed items={feed.items} /> : <p className="text-sm text-muted">Activity is unavailable right now.</p>}
          <Link href="/squad/today" className={`${linkClass} inline-flex min-h-11 items-center gap-1.5 self-start text-sm`}>
            See today&apos;s workouts
            <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
          </Link>
        </section>

        {pulse ? <SquadToday members={pulse.members} /> : null}
        {program ? <ProgramCard data={program} today={localDate(new Date(), profile.timezone)} /> : null}
        {raid ? <RaidCard data={raid} timezone={profile.timezone} /> : null}

        {weight ? <BodyweightSquadCard initialView={weight} timezone={profile.timezone} /> : null}

        <TitleRace data={league} />
      </RosterColorsProvider>
    </div>
  );
}

export default function SquadPage() {
  return (
    <Suspense fallback={<BrandLoader />}>
      <SquadContent />
    </Suspense>
  );
}
