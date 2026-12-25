import Link from "next/link";
import { ChevronDown } from "lucide-react";
import type { LabResults } from "@calci/shared";
import { LabTrendLine } from "@/lib/lab-trend";
import { LAB_COPY, LAB_NORMAL, LAB_NOTE, LAB_SECTIONS, LAB_SECTION_OF, labChange, labTests, labValue, shortDate, type LabSection } from "@/lib/plain";
import { linkClass, secondaryButtonClass } from "./form-bits";

/**
 * Feature 044: the member's own blood test results, laid out like the lab's sheet (name left, value right).
 * Each has a plain note on what it is. Rows with two or more readings open to a chart and every reading. Server-rendered; `<details>` does the opening.
 */

type Marker = LabResults["markers"][number];

function Value({ value, unit }: { value: number; unit?: string }) {
  return (
    <span className="shrink-0 whitespace-nowrap text-right">
      <span className="text-xl font-semibold text-ink">{labValue(value)}</span>
      {unit ? <span className="ml-1 text-sm text-muted">{unit}</span> : null}
    </span>
  );
}

/** Stretches to its box: the line keeps its weight and the dots, being HTML, stay round. */
function TrendLine({ line, allDots = false }: { line: LabTrendLine; allDots?: boolean }) {
  const last = line.points.length - 1;
  return (
    <span aria-hidden className="relative block h-full w-full">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        <polyline points={line.polyline()} fill="none" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="stroke-ink-2" />
      </svg>
      {line.points.map((p, i) =>
        allDots || i === last ? (
          <span
            key={p.date}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${allDots ? "size-2.5 ring-2 ring-paper" : "size-1.5"} ${i === last ? "bg-accent" : "bg-ink-2"}`}
          />
        ) : null,
      )}
    </span>
  );
}

/** Name and value on one line, then what it means across the full width. */
function RowText({ id, label, value, unit, older }: { id: keyof typeof LAB_NOTE; label: string; value: number; unit?: string; older: string | null }) {
  return (
    <>
      <span className="flex items-baseline justify-between gap-4">
        <span className="min-w-0 font-medium text-ink">{label}</span>
        <Value value={value} {...(unit ? { unit } : {})} />
      </span>
      <span className="mt-0.5 block max-w-prose text-pretty text-sm leading-relaxed text-ink-2">{LAB_NOTE[id]}</span>
      <span className="mt-1 block text-sm text-muted">
        {LAB_COPY.normal} <span className="font-medium text-ink">{LAB_NORMAL[id]}</span>
      </span>
      {older ? <span className="mt-1 block text-sm text-muted">{older}</span> : null}
    </>
  );
}

function MarkerRow({ marker, lastDate }: { marker: Marker; lastDate: string | null }) {
  const { key, label, unit, latest, previous, change, points } = marker;
  const text = <RowText id={key} label={label} value={latest.value} unit={unit} older={latest.date === lastDate ? null : LAB_COPY.from(latest.date)} />;
  if (!previous || change === null) return <li className="py-4">{text}</li>;
  const line = new LabTrendLine(points);
  return (
    <li>
      <details className="group">
        <summary className="-mx-2 block cursor-pointer list-none rounded-md px-2 py-4 transition-colors duration-150 hover:bg-press active:bg-press active:duration-0 [&::-webkit-details-marker]:hidden">
          {text}
          <span className="mt-2 flex items-center gap-3 text-sm text-muted">
            <span className="flex-1">{labChange(change, previous.date, latest.date)}</span>
            <span className="block h-5 w-16 shrink-0 group-open:invisible">
              <TrendLine line={line} />
            </span>
            <ChevronDown aria-hidden size={18} strokeWidth={1.75} className="-mr-1 shrink-0 transition-transform duration-150 group-open:rotate-180" />
          </span>
        </summary>
        <div className="pb-6 pt-3">
          <div className="mx-1.5 h-28">
            <TrendLine line={line} allDots />
          </div>
          <div aria-hidden className="mt-3 flex justify-between text-xs text-muted">
            <span>{shortDate(points[0]!.date)}</span>
            <span>{shortDate(latest.date)}</span>
          </div>
          <ul aria-label={`${label}: all results`} className="mt-4 flex flex-col gap-1.5 text-sm">
            {points.toReversed().map((p) => (
              <li key={p.date} className="flex justify-between gap-4">
                <span className="text-muted">{shortDate(p.date)}</span>
                <span className="font-medium text-ink">
                  {labValue(p.value)} {unit}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </details>
    </li>
  );
}

function RatioRow({ id, ratio, lastDate }: { id: "tcHdl" | "tgHdl"; ratio: LabResults["ratios"]["tcHdl"]; lastDate: string | null }) {
  if (!ratio) return null;
  return (
    <li className="py-4">
      <RowText id={id} label={LAB_COPY[id]} value={ratio.value} older={ratio.date === lastDate ? null : LAB_COPY.from(ratio.date)} />
    </li>
  );
}

export function LabResultsView({ results }: { results: LabResults }) {
  const { reportCount, firstDate, lastDate, markers, ratios } = results;
  if (!firstDate || !lastDate) {
    return (
      <div className="flex flex-col items-start gap-3">
        <h2 className="text-xl font-semibold">{LAB_COPY.emptyTitle}</h2>
        <p className="max-w-prose text-ink-2">{LAB_COPY.empty}</p>
        <Link href="/settings#ai" className={`${secondaryButtonClass} mt-2`}>
          {LAB_COPY.connect}
        </Link>
      </div>
    );
  }
  const sections = (Object.keys(LAB_SECTIONS) as LabSection[])
    .map((id) => ({ id, rows: markers.filter((m) => LAB_SECTION_OF[m.key] === id) }))
    .filter((s) => s.rows.length > 0);
  return (
    <div className="flex flex-col gap-9">
      <div>
        <p className="text-lg font-medium text-ink">
          {LAB_COPY.latest}: {shortDate(lastDate)}
        </p>
        <p className="text-sm text-muted">{labTests(reportCount, firstDate)}</p>
        {reportCount === 1 ? <p className="mt-2 text-sm text-ink-2">{LAB_COPY.oneTest}</p> : null}
      </div>
      {sections.map(({ id, rows }) => (
        <section key={id} aria-labelledby={`lab-${id}`}>
          <h2 id={`lab-${id}`} className="border-b border-line-strong pb-2 text-lg font-semibold">
            {LAB_SECTIONS[id]}
          </h2>
          <ul className="divide-y divide-hairline">
            {rows.map((m) => (
              <MarkerRow key={m.key} marker={m} lastDate={lastDate} />
            ))}
            {id === "lipids" ? (
              <>
                <RatioRow id="tcHdl" ratio={ratios.tcHdl} lastDate={lastDate} />
                <RatioRow id="tgHdl" ratio={ratios.tgHdl} lastDate={lastDate} />
              </>
            ) : null}
          </ul>
        </section>
      ))}
      <div className="flex max-w-prose flex-col gap-3 text-sm text-ink-2">
        <p>{LAB_COPY.ranges}</p>
        <p>
          {LAB_COPY.add}{" "}
          <Link href="/settings#ai" className={linkClass}>
            {LAB_COPY.connect}
          </Link>
        </p>
      </div>
    </div>
  );
}
