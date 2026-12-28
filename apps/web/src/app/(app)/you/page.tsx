import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BrandLoader } from "@/components/brand";
import { requireProfile } from "@/server/session";

export const metadata = { title: "You · SquadFit" };

/**
 * Feature 045: the You tab's address. It opens your own squad profile (streak, PRs, heatmap, history, weight card),
 * which already links to Settings. A fixed address lets the tab bar link here before the session has loaded.
 */
async function YouRedirect(): Promise<never> {
  const { userId } = await requireProfile();
  // No user id yet (an old session): Settings is the other half of "you".
  redirect(userId ? `/squad/${userId}` : "/settings");
}

export default function YouPage() {
  // The session is read inside <Suspense> only (Cache Components).
  return (
    <Suspense fallback={<BrandLoader />}>
      <YouRedirect />
    </Suspense>
  );
}
