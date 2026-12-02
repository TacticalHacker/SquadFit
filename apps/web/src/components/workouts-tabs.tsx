import Link from "next/link";

/**
 * "Gym | Activities" switch inside Workouts (FR-021, clarification 2). Gym is the default tab. Keeps the viewed day.
 * Borderless: a surface-1 pill sits behind the active mode.
 */
export function WorkoutsTabs({ active, date, today }: { active: "activities" | "gym"; date: string; today: string }) {
  const q = date === today ? "" : `?date=${date}`;
  const tabs = [
    { key: "gym", href: `/workouts/gym${q}`, label: "Gym" },
    { key: "activities", href: `/workouts${q}`, label: "Activities" },
  ] as const;
  return (
    <nav aria-label="Workout type" className="flex shrink-0 gap-0.5">
      {tabs.map((t) => {
        const current = t.key === active;
        return (
          <Link
            key={t.key}
            href={t.href}
            {...(current ? { "aria-current": "page" as const } : {})}
            className={`flex min-h-11 items-center rounded-md px-3 text-sm font-medium transition-colors duration-150 active:duration-0 ${
              current ? "bg-surface-1 text-ink" : "text-muted hover:bg-press hover:text-ink active:bg-press"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
