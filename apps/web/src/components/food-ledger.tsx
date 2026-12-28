import type { FoodLedger } from "@calci/shared";
import { noticeWarnClass } from "./form-bits";

const fmt = (n: number) => n.toLocaleString("en");

/**
 * Remaining against the (net) target, plus eaten, burned, net and macro totals. Feature 045 (in the mockups' card
 * style): the calories left in big condensed numbers over one thick bar, then tiles for eaten / burned / net and for
 * each macro (protein filling toward its target when there is one).
 */
export function FoodLedgerCard({ ledger }: { ledger: FoodLedger }) {
  const over = ledger.remaining < 0;
  const used = ledger.target > 0 ? Math.min(1, Math.max(0, ledger.net / ledger.target)) : 0;
  const m = ledger.macros;
  return (
    <section aria-label="Day summary" aria-live="polite" className="flex flex-col gap-2">
      <div className="flex flex-col gap-2.5 rounded-card bg-surface px-4 py-3.5">
        <p className="flex items-end gap-3">
          <span className={`num text-[4.5rem] leading-[0.85] font-extrabold ${over ? "text-warning" : "text-accent"}`}>{fmt(Math.abs(ledger.remaining))}</span>
          <span className="flex flex-col pb-1">
            <span className={`font-display text-xl leading-none font-extrabold uppercase ${over ? "text-warning" : "text-ink"}`}>{over ? "kcal over" : "kcal left"}</span>
            <span className="text-xs text-muted">Target {fmt(ledger.target)} kcal, eaten minus burned</span>
          </span>
        </p>
        <div role="img" aria-label={`${fmt(Math.max(0, ledger.net))} of ${fmt(ledger.target)} calories used`} className="h-3.5 overflow-hidden rounded-full bg-line">
          <div className={`h-full rounded-full ${over ? "bg-warning" : "bg-accent-fill"}`} style={{ width: `${over ? 100 : used * 100}%` }} />
        </div>
      </div>

      {ledger.pending > 0 ? (
        <p className={noticeWarnClass}>
          {ledger.pending === 1 ? "1 meal" : `${ledger.pending} meals`} pending analysis, not counted yet
        </p>
      ) : null}

      <dl className="grid grid-cols-3 gap-2">
        <Tile label="Eaten" value={fmt(ledger.eaten)} unit="kcal" />
        <Tile label="Burned" value={fmt(ledger.burned)} unit="kcal" />
        <Tile label="Net" value={fmt(ledger.net)} unit="kcal" />
      </dl>

      <dl className="grid grid-cols-3 gap-2">
        <Tile label="Protein" value={String(m.protein)} unit={ledger.proteinTarget ? `/ ${ledger.proteinTarget} g` : "g"} bar="bg-protein" fraction={ledger.proteinTarget ? m.protein / ledger.proteinTarget : null} />
        <Tile label="Carbs" value={String(m.carbs)} unit="g" bar="bg-carbs" fraction={null} />
        <Tile label="Fat" value={String(m.fat)} unit="g" bar="bg-fat" fraction={null} />
      </dl>
      {m.entriesWithoutMacros > 0 ? (
        <p className="px-1 text-xs text-muted">
          {m.entriesWithoutMacros === 1 ? "1 item has" : `${m.entriesWithoutMacros} items have`} no macros, so these totals are partial.
        </p>
      ) : null}
    </section>
  );
}

/**
 * One figure: label, the number in the condensed face, its unit. A macro tile carries its colour as a bar: filled
 * toward the target when there is one, otherwise a short mark of the colour.
 */
function Tile({ label, value, unit, bar, fraction }: { label: string; value: string; unit: string; bar?: string; fraction?: number | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-lg bg-surface p-3">
      <dt className="truncate text-xs font-semibold text-muted">{label}</dt>
      <dd className="flex min-w-0 items-baseline gap-1">
        <span className="num text-[1.75rem] leading-none font-extrabold">{value}</span>
        <span className="truncate text-xs text-muted">{unit}</span>
      </dd>
      {bar ? (
        <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-line">
          <span className={`block h-full rounded-full ${bar}`} style={{ width: fraction == null ? "24%" : `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%` }} />
        </span>
      ) : null}
    </div>
  );
}
