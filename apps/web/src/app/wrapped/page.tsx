import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WrappedResponseSchema } from "@calci/shared";
import { BrandLoader } from "@/components/brand";
import { WrappedStory } from "@/components/wrapped/wrapped-story";
import { ApiRequestError, apiFetch } from "@/server/api";
import { requireProfile } from "@/server/session";
import { plexDisplay } from "./fonts";

export const metadata: Metadata = { title: "Wrapped 2026 · SquadFit" };
/** Safari tints its toolbar with this: the dark page colour (--bg in .theme-dark), whatever the OS mode. */
export const viewport: Viewport = { themeColor: "#141310" };

async function WrappedContent({ searchParams }: { searchParams: PageProps<"/wrapped">["searchParams"] }) {
  const { username } = await requireProfile();
  const params = await searchParams;
  // Admins only: the API ignores the flag for everyone else.
  const preview = params.preview === "1";
  // When it opened by itself from a Workouts tab, closing goes back to the logger. Only these paths, never one from the URL.
  const closeHref = params.from === "gym" ? "/workouts/gym" : params.from === "activities" ? "/workouts" : "/squad";
  const data = await apiFetch(preview ? "/squad/wrapped?preview=1" : "/squad/wrapped", { schema: WrappedResponseSchema }).catch(
    (err: unknown) => {
      if (err instanceof ApiRequestError && err.status === 404 && err.code === "NOT_OPEN") notFound();
      throw err;
    },
  );
  return <WrappedStory data={data} username={username} closeHref={closeHref} />;
}

/** Feature 038: the year-end story. Its own segment, so there is no app header or tab bar; dark whatever the OS says. */
export default function WrappedPage({ searchParams }: PageProps<"/wrapped">) {
  return (
    <main className={`${plexDisplay.variable} theme-dark fixed inset-0 overflow-hidden bg-paper text-ink`}>
      <Suspense fallback={<BrandLoader dark />}>
        <WrappedContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
