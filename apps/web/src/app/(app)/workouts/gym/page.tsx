import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CoachPulseResponseSchema, DateSchema, SquadPulseSchema, GymViewSchema, SummaryRangeResponseSchema, addDays, seasonFor } from "@calci/shared";
import { DayNav } from "@/components/day-nav";
import { DayStrip } from "@/components/day-strip";
import { PulseBar } from "@/components/pulse-bar";
import { SeasonGreeting } from "@/components/season-greeting";
import { SquadStrip } from "@/components/squad-strip";
import { GymScreen } from "@/components/gym-screen";
import { WorkoutsTabs } from "@/components/workouts-tabs";
import { seasonGreetingText } from "@/lib/plain";
import { ApiRequestError, apiFetch } from "@/server/api";
import { requireProfile } from "@/server/session";

export const metadata = { title: "Gym · SquadFit" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function GymContent({ searchParams }: { searchParams: PageProps<"/workouts/gym">["searchParams"] }) {
  const { username, profile } = await requireProfile();
  const params = await searchParams;
  const raw = first(params.date);
  const open = first(params.open) ?? null;
  if (raw !== undefined && !DateSchema.safeParse(raw).success) redirect("/workouts/gym");

  // A future date is rejected by the API (400, from the server's own "today"); fall back to today.
  const view = await apiFetch(`/workouts/gym${raw ? `?date=${raw}` : ""}`, { schema: GymViewSchema }).catch((err: unknown) => {
    if (raw && err instanceof ApiRequestError && err.status === 400) redirect("/workouts/gym");
    throw err;
  });
  // Same strip and weekly streak as the Activities tab (FR-021).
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
    <div className="flex flex-col gap-4">
      <DayNav date={view.date} today={view.today} basePath="/workouts/gym" streak={streak} />
      {view.date === view.today && season.greeting ? (
        <SeasonGreeting username={username} date={view.today} text={seasonGreetingText(season, profile.displayName)} />
      ) : null}
      {strip ? <DayStrip days={strip.days} current={view.date} today={view.today} basePath="/workouts/gym" /> : null}
      {squad ? <SquadStrip initial={squad} /> : null}
      <GymScreen
        initialView={view}
        username={username}
        openId={open}
        tabs={<WorkoutsTabs active="gym" date={view.date} today={view.today} />}
      />
      {/* The coach supports the logger, so it sits after the list (Product Principle 1: fast logging wins). */}
      {pulse?.note && pulse.metrics ? (
        <PulseBar key={pulse.note.updatedAt} note={pulse.note} metrics={pulse.metrics} proteinTarget={profile.dailyProteinTarget} />
      ) : null}
    </div>
  );
}

export default function GymPage(props: PageProps<"/workouts/gym">) {
  return (
    <Suspense fallback={<GymSkeleton />}>
      <GymContent searchParams={props.searchParams} />
    </Suspense>
  );
}

/** Blocks the size of the final layout, so nothing jumps when the data arrives. */
function GymSkeleton() {
  const block = "rounded-md bg-surface-1";
  return (
    <div aria-busy="true" aria-label="Loading" className="flex flex-col gap-4">
      <div className="flex h-11 items-center justify-between">
        <div className={`h-6 w-48 ${block}`} />
        <div className={`h-6 w-28 rounded-full ${block}`} />
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className={`mx-auto h-14 w-12 ${block}`} />
        ))}
      </div>
      <div className={`h-11 ${block}`} />
      <div className="flex h-11 items-center justify-between">
        <div className={`h-9 w-44 ${block}`} />
        <div className={`h-4 w-28 ${block}`} />
      </div>
      <div className={`h-9 ${block}`} />
      <div className={`h-11 ${block}`} />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className={`h-14 ${block}`} />
      ))}
    </div>
  );
}
