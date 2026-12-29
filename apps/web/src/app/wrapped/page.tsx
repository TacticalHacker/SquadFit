import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WrappedResponseSchema } from "@calci/shared";
import { BrandLoader } from "@/components/brand";
import { WrappedStory } from "@/components/wrapped/wrapped-story";
import { ApiRequestError, apiFetch } from "@/server/api";
import { requireProfile } from "@/server/session";
import { barlowDisplay } from "./fonts";

export const metadata: Metadata = { title: "Wrapped 2026 · SquadFit" };
/** Safari tints its toolbar with this: the charcoal page colour (--bg in .theme-chalk-dark), whatever the OS mode. */
export const viewport: Viewport = { themeColor: "#111315" };

async function WrappedContent({ searchParams }: { searchParams: PageProps<"/wrapped">["searchParams"] }) {
  const { username } = await requireProfile();
  // Admins only: the API ignores the flag for everyone else.
  const preview = (await searchParams).preview === "1";
  const data = await apiFetch(preview ? "/squad/wrapped?preview=1" : "/squad/wrapped", { schema: WrappedResponseSchema }).catch(
    (err: unknown) => {
      if (err instanceof ApiRequestError && err.status === 404 && err.code === "NOT_OPEN") notFound();
      throw err;
    },
  );
  return <WrappedStory data={data} username={username} />;
}

/**
 * Feature 038: the year-end story. Its own segment, so there is no app header or tab bar; dark whatever the OS says,
 * in the chalkboard look (feature 045).
 */
export default function WrappedPage({ searchParams }: PageProps<"/wrapped">) {
  return (
    <main className={`${barlowDisplay.variable} theme-chalk-dark fixed inset-0 overflow-hidden bg-paper text-ink`}>
      <Suspense fallback={<BrandLoader dark />}>
        <WrappedContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
