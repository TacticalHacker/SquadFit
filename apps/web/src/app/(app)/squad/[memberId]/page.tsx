import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { MemberProfileSchema, TimelineSchema, WeightViewSchema } from "@calci/shared";
import { BodyweightSquadCard } from "@/components/bodyweight-squad-card";
import { linkClass } from "@/components/form-bits";
import { MemberProfileView } from "@/components/member-profile";
import { Timeline } from "@/components/timeline";
import { ApiRequestError, apiFetch } from "@/server/api";
import { requireProfile } from "@/server/session";
import { BrandLoader } from "@/components/brand";

export const metadata = { title: "Member · SquadFit" };

async function MemberContent({ params }: { params: PageProps<"/squad/[memberId]">["params"] }) {
  const { userId, profile: own } = await requireProfile();
  const { memberId } = await params;
  const id = encodeURIComponent(memberId);
  const isYou = memberId === userId;
  const loaded = await Promise.all([
    apiFetch(`/squad/members/${id}`, { schema: MemberProfileSchema }),
    apiFetch(`/squad/members/${id}/timeline`, { schema: TimelineSchema }),
    // Feature 026: bodyweight moved off /squad to your own profile, for your eyes only (FR-032). Optional.
    isYou ? apiFetch("/me/weight?range=M", { schema: WeightViewSchema }).catch(() => null) : Promise.resolve(null),
  ]).catch((err: unknown) => {
    if (err instanceof ApiRequestError && err.code === "MEMBER_PRIVATE") return null;
    throw err;
  });
  if (!loaded) {
    return <p className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">This member keeps their log private.</p>;
  }
  const [profile, timeline, weight] = loaded;
  return (
    <div className="flex flex-col gap-5">
      {/* Feature 045: your own profile is the You tab, so it has no way back to Squad; a friend's does. */}
      {isYou ? null : <BackToSquad />}
      <MemberProfileView profile={profile} />
      {weight ? <BodyweightSquadCard initialView={weight} timezone={own.timezone} /> : null}
      <section aria-labelledby="timeline-heading" className="flex flex-col gap-3">
        <h2 id="timeline-heading" className="text-xl font-semibold">
          Activity
        </h2>
        <Timeline memberId={memberId} initial={timeline} />
      </section>
    </div>
  );
}

export default function MemberPage(props: PageProps<"/squad/[memberId]">) {
  return (
    <div className="flex flex-col gap-4">
      <Suspense fallback={<BrandLoader />}>
        <MemberContent params={props.params} />
      </Suspense>
    </div>
  );
}

function BackToSquad() {
  return (
    <Link href="/squad" className={`${linkClass} -mb-3 inline-flex min-h-11 items-center gap-1.5 self-start text-sm`}>
      <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
      Squad
    </Link>
  );
}
