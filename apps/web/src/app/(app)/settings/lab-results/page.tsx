import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, Lock } from "lucide-react";
import { LabResultsSchema } from "@calci/shared";
import { BrandLoader } from "@/components/brand";
import { linkClass } from "@/components/form-bits";
import { LabResultsView } from "@/components/lab-results";
import { LAB_COPY } from "@/lib/plain";
import { apiFetch } from "@/server/api";
import { requireProfile } from "@/server/session";

export const metadata = { title: "Lab results · SquadFit" };

async function LabResultsContent() {
  await requireProfile();
  return <LabResultsView results={await apiFetch("/me/lab-results", { schema: LabResultsSchema })} />;
}

/** Feature 044: the member's own blood test results, view only. */
export default function LabResultsPage() {
  return (
    <div className="flex flex-col gap-4">
      <Link href="/settings" className={`${linkClass} inline-flex min-h-11 items-center gap-1.5 self-start text-sm`}>
        <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
        Settings
      </Link>
      <div className="mb-2 flex flex-col gap-1.5">
        <h1 className="text-3xl font-semibold tracking-[-0.02em]">{LAB_COPY.title}</h1>
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <Lock aria-hidden size={16} strokeWidth={1.75} />
          {LAB_COPY.private}
        </p>
      </div>
      <Suspense fallback={<BrandLoader />}>
        <LabResultsContent />
      </Suspense>
    </div>
  );
}
