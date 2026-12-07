import { addDays, daysBetween, type ProgramInfo, type ProgramYou } from "@calci/shared";
import { PROGRAM_COPY } from "@/lib/plain";

/**
 * Feature 027 (FR-010, FR-011): the member's own days, from their join date to the end. Counted days are filled; a past
 * day that didn't count is just empty (never red, never "missed"); future days are faint.
 */
export function ProgramCalendar({ program, you }: { program: ProgramInfo; you: ProgramYou }) {
  const from = you.joinDate ?? program.startDate;
  const n = daysBetween(from, program.endDate) + 1;
  if (n <= 0) return null;
  const counted = new Set(you.counted);
  const today = you.today?.date ?? null;
  const offset = daysBetween(program.startDate, from);

  return (
    <section aria-labelledby="program-days" className="flex flex-col gap-2">
      <h2 id="program-days" className="text-xl font-semibold">
        {PROGRAM_COPY.calendar}
      </h2>
      <ol className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: n }, (_, i) => {
          const date = addDays(from, i);
          const day = offset + i + 1;
          const isCounted = counted.has(date);
          const isToday = date === today;
          const future = today !== null ? date > today : false;
          const label = `Day ${day}${isCounted ? ", counted" : isToday ? ", today" : ""}`;
          return (
            <li
              key={date}
              aria-label={label}
              className={`flex aspect-square items-center justify-center rounded-md text-xs tabular-nums ${
                isCounted ? "bg-accent-fill font-semibold text-on-accent-fill" : future ? "bg-surface-2 text-faint" : "bg-surface-2 text-ink-2"
              } ${isToday ? "ring-2 ring-accent-fill ring-offset-1 ring-offset-paper" : ""}`}
            >
              {day}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
