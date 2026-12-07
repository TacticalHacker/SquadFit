import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { ProgramCardResponseSchema } from "@calci/shared";
import { cardClass, linkClass } from "@/components/form-bits";
import { ProgramActions } from "@/components/program-actions";
import { ProgramCalendar } from "@/components/program-calendar";
import { ProgramFinale } from "@/components/program-finale";
import { ProgramStickers } from "@/components/program-stickers";
import { ProgramWeeks } from "@/components/program-week";
import { Avatar } from "@/components/avatar";
import {
  PROGRAM_COPY,
  checksLine,
  clearLine,
  joinTargetLine,
  joinUntilLine,
  memberProgramLine,
  progressLine,
  squadLine,
  startsLine,
  suggestedTargetsLine,
  todayOpenLine,
  welcomeBackLine,
  weekFocusLine,
} from "@/lib/plain";
import { ApiRequestError, apiFetch } from "@/server/api";
import { requireProfile } from "@/server/session";

export const metadata = { title: "Program · SquadFit" };

const ID_RE = /^pg-\d{8}-[a-z0-9]{6}$/;

/** Feature 027 (FR-004, FR-009–FR-021): one program — pitch, how a day counts, the plan as plain text, your days. */
async function ProgramContent({ params }: { params: PageProps<"/squad/programs/[programId]">["params"] }) {
  await requireProfile();
  const { programId } = await params;
  if (!ID_RE.test(programId)) notFound();
  const data = await apiFetch(`/squad/program?id=${encodeURIComponent(programId)}`, { schema: ProgramCardResponseSchema }).catch((err: unknown) => {
    if (err instanceof ApiRequestError && err.status === 404) return null;
    throw err;
  });
  if (!data?.program || !data.you) notFound();
  const { program, squad, you } = data;
  const week = program.day !== null ? Math.floor((program.day - 1) / 7) : null;
  const focus = week !== null ? program.weekFocus[week] : undefined;
  const t = you.today;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-[-0.02em]">{program.name}</h1>
        <p className="text-sm text-muted">
          {program.status === "upcoming" ? `${startsLine(program.startDate)} · ${joinUntilLine(program.joinUntil)}` : null}
          {program.status === "live" && program.day !== null ? `Day ${program.day} of ${program.lengthDays}` : null}
        </p>
        {program.pitch ? <p className="text-ink-2">{program.pitch}</p> : null}
      </header>

      {focus ? <p className="rounded-md border border-accent bg-accent-soft px-4 py-2 text-sm text-ink">{weekFocusLine(week! + 1, focus)}</p> : null}

      {you.joined && program.status === "live" ? (
        <div className={`${cardClass} flex flex-col gap-1 p-4`}>
          <p className="font-medium tabular-nums">{progressLine(program.day, program.lengthDays, you.countedDays, you.target)}</p>
          {t ? <p className={`text-sm ${t.counts ? "text-success" : "text-ink-2"}`}>{t.counts ? (t.afterGap ? welcomeBackLine(t.day) : `Day ${t.day} counts`) : todayOpenLine(t.open, t.mealsNeeded)}</p> : null}
        </div>
      ) : null}

      <ProgramStickers programId={program.programId} you={you} />
      {you.final ? <ProgramFinale program={program} you={you} /> : null}

      <ProgramActions program={program} you={you} />

      <section aria-labelledby="how-heading" className="flex flex-col gap-1">
        <h2 id="how-heading" className="text-xl font-semibold">
          {PROGRAM_COPY.howItWorks}
        </h2>
        <p className="text-ink-2">{checksLine(program.checks)}</p>
        <p className="text-ink-2">{you.joined ? clearLine(you.target, you.windowDays) : joinTargetLine(you.target, you.windowDays, program.lengthDays)}</p>
        {program.suggestedTargets ? (
          <p className="text-sm text-muted">{suggestedTargetsLine(program.suggestedTargets.dailyCalorieTarget, program.suggestedTargets.dailyProteinTarget)}</p>
        ) : null}
      </section>

      {you.joined ? <ProgramCalendar program={program} you={you} /> : null}
      {you.joined ? <ProgramWeeks you={you} /> : null}

      <section aria-labelledby="plan-heading" className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 id="plan-heading" className="text-xl font-semibold">
            {PROGRAM_COPY.guidelines}
          </h2>
          <p className="text-sm text-muted">{PROGRAM_COPY.guidelinesNote}</p>
        </div>
        {program.sections.map((s, i) => (
          <div key={i} className={`${cardClass} flex flex-col gap-1 p-4`}>
            <h3 className="font-semibold">{s.title}</h3>
            {/* Admin text is plain text only (never HTML). */}
            <p className="whitespace-pre-line text-ink-2">{s.body}</p>
          </div>
        ))}
        {program.weekFocus.length ? (
          <ol className="flex flex-col gap-1 text-sm text-ink-2">
            {program.weekFocus.map((f, i) => (
              <li key={i} className={week === i ? "font-medium text-ink" : ""}>
                {weekFocusLine(i + 1, f)}
              </li>
            ))}
          </ol>
        ) : null}
      </section>

      {squad ? (
        <section aria-labelledby="who-heading" className="flex flex-col gap-2">
          <h2 id="who-heading" className="text-xl font-semibold">
            {PROGRAM_COPY.whoIsIn}
          </h2>
          <p className="text-sm text-muted tabular-nums">{squadLine(program.day, program.lengthDays, squad.joined, squad.showedUpToday)}</p>
          <ul className="flex flex-col gap-1">
            {squad.members.map((r) => (
              <li key={r.member.userId}>
                <Link href={`/squad/${r.member.userId}`} className="flex min-h-11 items-center gap-3 rounded-md px-1 hover:bg-surface-2">
                  <Avatar displayName={r.member.displayName} avatarUrl={r.member.avatarUrl} userId={r.member.userId} size={32} />
                  <span className="min-w-0 flex-1 truncate">{r.member.isYou ? `${r.member.displayName} (you)` : r.member.displayName}</span>
                  <span className="text-sm text-muted tabular-nums">
                    {memberProgramLine(r.countedDays, r.cleared, r.todayCounted)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export default function ProgramPage(props: PageProps<"/squad/programs/[programId]">) {
  return (
    <div className="flex flex-col gap-4">
      <Link href="/squad" className={`${linkClass} inline-flex min-h-11 items-center gap-1.5 text-sm`}>
        <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
        Squad
      </Link>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <ProgramContent params={props.params} />
      </Suspense>
    </div>
  );
}
