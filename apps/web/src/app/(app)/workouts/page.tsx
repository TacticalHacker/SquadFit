import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CoachPulseResponseSchema, DateSchema, SquadPulseSchema, DayViewSchema, SummaryRangeResponseSchema, addDays, seasonFor } from "@calci/shared";
import { DayNav } from "@/components/day-nav";
import { DayStrip } from "@/components/day-strip";
import { PulseBar } from "@/components/pulse-bar";
import { SeasonGreeting } from "@/components/season-greeting";
import { SquadStrip } from "@/components/squad-strip";
import { WorkoutChecklist } from "@/components/workout-checklist";
import { WorkoutsTabs } from "@/components/workouts-tabs";
import { linkClass } from "@/components/form-bits";
import { seasonGreetingText } from "@/lib/plain";
import { ApiRequestError, apiFetch } from "@/server/api";
import { requireProfile } from "@/server/session";
import { BrandLoader } from "@/components/brand";

export const metadata = { title: "Workouts · SquadFit" };

async function WorkoutsContent({ searchParams }: { searchParams: PageProps<"/workouts">["searchParams"] }) {
  const { username, profile } = await requireProfile();
  const params = await searchParams;
  const raw = Array.isArray(params.date) ? params.date[0] : params.date;
  if (raw !== undefined && !DateSchema.safeParse(raw).success) redirect("/workouts");

  // A future date is rejected by the API (400, from the server's own "today"); fall back to today (FR-016).
  const query = raw ? `?date=${raw}` : "";
  const view = await apiFetch(`/workouts${query}`, { schema: DayViewSchema }).catch((err: unknown) => {
    if (raw && err instanceof ApiRequestError && err.status === 400) redirect("/workouts");
    throw err;
  });
  // The strip needs the 7 days ending on the viewed date; the same response carries the weekly streak.
  const stripFrom = addDays(view.date, -6);
  const [strip, pulse, squad] = await Promise.all([
    // The strip and streak are context, not the logger: a failed fetch hides them instead of failing the page.
    apiFetch(`/workouts/summary?from=${stripFrom}&to=${view.date}`, { schema: SummaryRangeResponseSchema }).catch(() => null),
    // The coach note is decoration: a failed fetch must never break the screen (feature 007).
    apiFetch(`/coach-note?date=${view.date}`, { schema: CoachPulseResponseSchema }).catch(() => null),
    // Feature 023: the squad strip, today only. Decoration too: a failure hides it.
    view.date === view.today ? apiFetch("/squad/pulse", { schema: SquadPulseSchema }).catch(() => null) : null,
  ]);
  const streak = strip?.streak ?? null;
  const season = seasonFor(view.today);

  return (
    <div className="flex flex-col gap-6">
      <DayNav date={view.date} today={view.today} basePath="/workouts" streak={streak} />
      {view.date === view.today && season.greeting ? (
        <SeasonGreeting username={username} date={view.today} text={seasonGreetingText(season, profile.displayName)} />
      ) : null}
      {strip ? <DayStrip days={strip.days} current={view.date} today={view.today} /> : null}
      {squad ? <SquadStrip initial={squad} /> : null}
      <WorkoutsTabs active="activities" date={view.date} today={view.today} />
      <WorkoutChecklist initialView={view} />
      {/* Same order as the Gym tab: the coach after the list. */}
      {pulse?.note && pulse.metrics ? (
        <PulseBar key={pulse.note.updatedAt} note={pulse.note} metrics={pulse.metrics} proteinTarget={profile.dailyProteinTarget} />
      ) : null}
      <p className="text-sm">
        <Link href="/workouts/mine" className={linkClass}>
          My workouts
        </Link>
      </p>
    </div>
  );
}

export default function WorkoutsPage(props: PageProps<"/workouts">) {
  return (
    <Suspense fallback={<BrandLoader />}>
      <WorkoutsContent searchParams={props.searchParams} />
    </Suspense>
  );
}
