import { cacheLife } from "next/cache";
import { connection } from "next/server";
import { PulseResponseSchema, type PulseResponse } from "@calci/shared";
import { publicFetch } from "@/server/public-api";

/** Two anonymous counts (constitution VI, feature 009). Up to 10 minutes stale (FR-014); errors hide the strip. */
async function getPulse(): Promise<PulseResponse | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 3600 });
  try {
    return await publicFetch("/public/pulse", { schema: PulseResponseSchema });
  } catch {
    return null;
  }
}

const fmt = new Intl.NumberFormat("en");

const stripClass = "mx-auto w-full max-w-5xl px-4";
const lineClass = "flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-y border-line px-4 py-4 text-center text-sm text-muted";

/** Holds the strip's one-line height while it streams in, so the sections below don't jump down. */
export function PulseStripFallback() {
  return (
    <div aria-hidden className={stripClass}>
      <p className={lineClass}>&nbsp;</p>
    </div>
  );
}

export async function PulseStrip() {
  // Request time only: keeps the API out of `next build` (research R2).
  await connection();
  const pulse = await getPulse();
  if (!pulse || pulse.lifters === 0) return null;
  const workouts = pulse.workoutsLast7Days;
  return (
    <section aria-label="Squad pulse" className={stripClass}>
      <p className={lineClass}>
        <span className="flex items-center gap-2">
          <span aria-hidden className="size-2 rounded-full bg-success" />
          <span>
            Active squad: <strong className="font-semibold text-ink">{fmt.format(pulse.lifters)}</strong>{" "}
            {pulse.lifters === 1 ? "lifter" : "lifters"}
          </span>
        </span>
        <span aria-hidden className="text-faint">
          ·
        </span>
        <span>
          <strong className="font-semibold text-ink">{fmt.format(workouts)}</strong> {workouts === 1 ? "workout" : "workouts"} logged
          this week
        </span>
      </p>
    </section>
  );
}
