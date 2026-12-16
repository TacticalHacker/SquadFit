import Link from "next/link";
import { Suspense } from "react";
import { HallOfFameSchema } from "@calci/shared";
import { linkClass } from "@/components/form-bits";
import { HallOfFame } from "@/components/hall-of-fame";
import { LEAGUE_COPY } from "@/lib/plain";
import { apiFetch } from "@/server/api";
import { requireProfile } from "@/server/session";
import { BrandLoader } from "@/components/brand";

export const metadata = { title: "All-time records · SquadFit" };

/** Feature 026: the all-time records (feature 013's Hall of Fame), now a secondary view below the Title race. */
async function RecordsContent() {
  await requireProfile();
  const data = await apiFetch("/squad/hall-of-fame", { schema: HallOfFameSchema });
  return (
    <div className="flex flex-col gap-4">
      <Link href="/squad" className={`${linkClass} self-start text-sm`}>
        Squad
      </Link>
      <h1 className="text-3xl font-semibold tracking-[-0.02em]">{LEAGUE_COPY.records}</h1>
      <HallOfFame data={data} />
    </div>
  );
}

export default function RecordsPage() {
  return (
    <Suspense fallback={<BrandLoader />}>
      <RecordsContent />
    </Suspense>
  );
}
