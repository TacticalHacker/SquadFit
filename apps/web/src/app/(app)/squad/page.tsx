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
import { TargetsPrompt } from "@/components/targets-prompt";
import { TitleRace } from "@/components/title-race";
import { WrappedCard } from "@/components/wrapped/wrapped-card";
import { apiFetch } from "@/server/api";
import { requireProfile } from "@/server/session";
import { BrandLoader } from "@/components/brand";

export const metadata = { title: "Squad · SquadFit" };

/**
 * Today (who trained), the league with the rival line inside it, Program, Raid, Feed, Title race. One-time prompts and the hidden notice stay
 * above the league. Your own bodyweight card sits under the feed (only you see it).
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
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">Squad</h1>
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

        {pulse ? <SquadToday members={pulse.members} /> : null}
        <LeagueBoard data={league}>
          <RivalCard data={league} embedded />
        </LeagueBoard>
        {program ? <ProgramCard data={program} today={localDate(new Date(), profile.timezone)} /> : null}
        {raid ? <RaidCard data={raid} timezone={profile.timezone} /> : null}

        <section aria-labelledby="activity-heading" className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="activity-heading" className="font-display text-2xl font-bold">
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
