import Link from "next/link";
import { CalendarCheck, Crown, Settings, Trophy } from "lucide-react";
import type { MemberProfile as Profile } from "@calci/shared";
import { INFO, PROFILE_COPY, crownsLine, kg, profileProgramLine, programsClearedLabel, raidsClearedLabel, weekCompare } from "@/lib/plain";
import { Avatar } from "./avatar";
import { ClubBadge } from "./club-badge";
import { InfoTip } from "./info-tip";
import { cardClass, linkClass } from "./form-bits";
import { Heatmap } from "./heatmap";
import { TitleChips } from "./league-board";
import { StepsChart } from "./steps-chart";
import { PrList, StreakHero, WeekRings } from "./profile-cards";

const shortDate = (d: string) =>
  new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/** Header, streak, week rings, PR list and heatmap of one member (feature 011; layout from the You mockup, feature 045). The timeline is rendered by the page. */
export function MemberProfileView({ profile }: { profile: Profile }) {
  const { member } = profile;
  return (
    <div className="flex flex-col gap-5">
      {/* Feature 045 (You mockup): a small line over a big condensed heading ("YOU" on your own profile), then the
          streak card and this week's rings. */}
      <header className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="truncate text-[0.8125rem] font-semibold tracking-wider text-muted uppercase">
            {profile.isYou ? `${member.displayName} · ${PROFILE_COPY.since(shortDate(profile.memberSince))}` : PROFILE_COPY.since(shortDate(profile.memberSince))}
          </p>
          <h1 className="truncate font-display text-[2.625rem] leading-none font-extrabold uppercase">{profile.isYou ? PROFILE_COPY.you : member.displayName}</h1>
        </div>
        <Avatar displayName={member.displayName} avatarUrl={member.avatarUrl} userId={member.userId} size={48} />
      </header>
      <StreakHero streak={profile.streak} isYou={profile.isYou} />
      <WeekRings profile={profile} />
      <PrList prs={profile.prs} />
      <div className="flex flex-col gap-4">
        {profile.weightLifted.thisWeek > 0 || profile.weightLifted.lastWeek > 0 ? (
          <div className="flex flex-col">
            <p className="flex items-center gap-0.5 text-xs text-muted">
              Total weight lifted this week
              <InfoTip title="Total weight lifted" text={INFO.totalLifted} />
            </p>
            <p className="text-lg font-semibold tabular-nums text-ink">{kg(profile.weightLifted.thisWeek)}</p>
            <p className="text-sm text-muted">
              {weekCompare(profile.weightLifted.thisWeek, profile.weightLifted.lastWeek) ?? "Nothing lifted last week to compare with"}
            </p>
          </div>
        ) : null}
        {profile.badges.length > 0 ? (
          <ul aria-label="Club badges" className="flex flex-wrap gap-1.5">
            {profile.badges.map((b) => (
              <li key={b.club}>
                <ClubBadge club={b.club} full />
              </li>
            ))}
          </ul>
        ) : null}
        {profile.crowns > 0 || profile.titles.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {profile.crowns > 0 ? (
              <p
                title="Weeks won in the squad league"
                className="inline-flex items-center gap-1 rounded-full border border-accent bg-accent-soft px-2.5 py-0.5 text-xs font-medium tabular-nums text-accent"
              >
                <Crown aria-hidden size={14} strokeWidth={1.75} />
                <span className="sr-only">Weeks won in the league: </span>
                {crownsLine(profile.crowns)}
              </p>
            ) : null}
            <TitleChips titles={profile.titles} />
          </div>
        ) : null}
        {profile.raidsCleared > 0 ? (
          <p className="inline-flex items-center gap-1.5 self-start rounded-full border border-accent bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">
            <Trophy aria-hidden size={14} strokeWidth={1.75} />
            {raidsClearedLabel(profile.raidsCleared)}
          </p>
        ) : null}
        {profile.programsCleared > 0 ? (
          <p className="inline-flex items-center gap-1.5 self-start rounded-full border border-accent bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">
            <Trophy aria-hidden size={14} strokeWidth={1.75} />
            {programsClearedLabel(profile.programsCleared)}
          </p>
        ) : null}
        {profile.program ? (
          // Feature 027: "In the 30-Day Lean Cut · 9 days" (counted days only; never a goal or weight).
          <Link href={`/squad/programs/${profile.program.programId}`} className={`${linkClass} inline-flex min-h-11 items-center gap-1.5 self-start text-sm`}>
            <CalendarCheck aria-hidden size={16} strokeWidth={1.75} />
            {profileProgramLine(profile.program.name, profile.program.countedDays)}
          </Link>
        ) : null}
        {profile.isYou ? (
          <Link href="/settings#squad" className={`${linkClass} inline-flex min-h-11 items-center gap-1.5 text-sm`}>
            <Settings aria-hidden size={16} strokeWidth={1.75} />
            Edit sharing settings
          </Link>
        ) : null}
      </div>

      <section aria-labelledby="heat-heading" className="flex flex-col gap-2">
        <Heatmap cells={profile.heatmap.cells} headingId="heat-heading" title="Last 12 weeks" />
      </section>

      {profile.steps ? (
        <section aria-labelledby="steps-heading" className="flex flex-col gap-2">
          <h2 id="steps-heading" className="text-xl font-semibold">
            Steps · last 30 days
          </h2>
          {profile.isYou && !profile.steps.shared ? (
            <p className="text-sm text-muted">
              Only you can see your steps.{" "}
              <Link href="/settings#health" className={linkClass}>
                Change in Settings
              </Link>
            </p>
          ) : null}
          <div className={`${cardClass} p-3`}>
            <StepsChart days={profile.steps.days} goal={profile.steps.goal} />
          </div>
        </section>
      ) : null}
    </div>
  );
}
