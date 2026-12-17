"use client";

import { useState, type ChangeEvent, type ReactNode } from "react";
import { MEALS, MEAL_LABEL, macroShare, type FoodEntry, type FoodItem, type Macros, type Meal } from "@calci/shared";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { draftTotal, draftsFor, emptyDraft, parseDrafts, scaleOnAmount, type ItemDraft } from "@/lib/meal-items";
import { BottomSheet, SheetClose } from "./bottom-sheet";
import { buttonClass, dangerLinkClass, inputClass, noticeErrorClass } from "./form-bits";

/*
 * Feature 035, design B ("macro rings"): a logged meal as a card with three rings (each macro's share of the
 * meal's calories) and a small tile per food, plus a sheet to fix the numbers food by food.
 */

const MACROS = [
  { key: "protein", label: "Protein", short: "P", text: "text-protein", stroke: "stroke-protein", bg: "bg-protein" },
  { key: "carbs", label: "Carbs", short: "C", text: "text-carbs", stroke: "stroke-carbs", bg: "bg-carbs" },
  { key: "fat", label: "Fat", short: "F", text: "text-fat", stroke: "stroke-fat", bg: "bg-fat" },
] as const;

const R = 26;
const CIRC = 2 * Math.PI * R;
const fmt = (n: number) => n.toLocaleString("en");

function Ring({ grams, share, m }: { grams: number; share: number; m: (typeof MACROS)[number] }) {
  return (
    <span
      role="img"
      aria-label={`${m.label} ${grams} g, ${Math.round(share * 100)}% of this meal's calories`}
      className="flex flex-col items-center gap-1"
    >
      <span className="relative block size-16">
        <svg viewBox="0 0 64 64" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="32" cy="32" r={R} fill="none" strokeWidth="7" className="stroke-surface-2" />
          <circle
            cx="32"
            cy="32"
            r={R}
            fill="none"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={`${CIRC * share} ${CIRC}`}
            className={m.stroke}
          />
        </svg>
        <span className="absolute inset-0 flex items-baseline justify-center pt-[22px] font-mono text-base font-medium leading-none">
          {grams}
          <span className="font-sans text-[10px] text-muted">g</span>
        </span>
      </span>
      <span className={`text-xs font-semibold ${m.text}`}>{m.label}</span>
    </span>
  );
}

/** A thin bar split by each macro's share of the calories. */
export function MacroBar({ macros, className = "h-1.5" }: { macros: Macros; className?: string }) {
  const s = macroShare(macros);
  if (!s) return <span className={`block rounded-full bg-surface-2 ${className}`} />;
  return (
    <span aria-hidden="true" className={`flex gap-0.5 overflow-hidden rounded-full ${className}`}>
      {MACROS.map((m) => (s[m.key] > 0 ? <span key={m.key} className={m.bg} style={{ width: `${s[m.key] * 100}%` }} /> : null))}
    </span>
  );
}

function ItemTile({ item }: { item: FoodItem }) {
  return (
    <span className="flex min-w-0 flex-col gap-1.5 rounded-md bg-surface-2 p-2.5">
      <span className="line-clamp-2 text-sm font-semibold leading-tight">{item.name}</span>
      {item.amount ? <span className="-mt-1 truncate text-xs text-muted">{item.amount}</span> : null}
      <span className="font-mono text-lg font-medium leading-none">
        {item.calories}
        <span className="ml-0.5 font-sans text-[11px] font-normal text-muted">kcal</span>
      </span>
      <MacroBar macros={item} className="h-1" />
      <span className="flex flex-wrap gap-x-1.5 text-[11px] font-medium">
        {MACROS.map((m) => (
          <span key={m.key} className={`whitespace-nowrap ${m.text}`}>
            {m.short} {item[m.key]}
          </span>
        ))}
      </span>
    </span>
  );
}

/**
 * The card: photo banner (or a plain header), rings and the food tiles. The whole card is one button that opens
 * the edit sheet, so it is as easy to hit between sets as the old row.
 */
export function MealCard({
  entry,
  title,
  badge,
  photoUrl,
  editable,
  onOpen,
  children,
}: {
  entry: FoodEntry;
  title: string;
  badge: ReactNode;
  photoUrl?: string | undefined;
  editable: boolean;
  onOpen: () => void;
  /** The edit sheet, when open. */
  children?: ReactNode;
}) {
  const share = entry.macros ? macroShare(entry.macros) : null;
  const items = entry.items ?? [];
  const kcal = (
    <span className="shrink-0 font-mono text-2xl font-medium leading-none">
      {fmt(entry.calories)}
      <span className="ml-1 font-sans text-xs font-normal text-ink-2">kcal</span>
    </span>
  );
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        disabled={!editable}
        aria-haspopup="dialog"
        aria-label={`${title}, ${entry.calories} kcal. ${editable ? "Fix the numbers" : ""}`.trim()}
        className="block w-full pb-3 text-left transition-colors duration-150 enabled:active:bg-surface-2 enabled:active:duration-0"
      >
        {photoUrl ? (
          <span className="relative block h-32 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL or local preview */}
            <img src={photoUrl} alt="" className="absolute inset-0 size-full object-cover" />
            <span
              aria-hidden="true"
              className="absolute inset-0"
              style={{ backgroundImage: "linear-gradient(to bottom, transparent 10%, var(--surface) 96%)" }}
            />
            <span className="absolute inset-x-4 bottom-2 flex items-end justify-between gap-3">
              <span className="min-w-0">
                {badge}
                <span className="mt-1 block truncate text-lg font-semibold">{title}</span>
              </span>
              {kcal}
            </span>
          </span>
        ) : (
          <span className="flex items-end justify-between gap-3 px-4 pt-3">
            <span className="min-w-0">
              {badge}
              <span className="mt-1 block truncate text-lg font-semibold">{title}</span>
            </span>
            {kcal}
          </span>
        )}

        {entry.macros && share ? (
          <span className="mt-3 flex justify-around px-4">
            {MACROS.map((m) => (
              <Ring key={m.key} grams={entry.macros![m.key]} share={share[m.key]} m={m} />
            ))}
          </span>
        ) : (
          <span className="mt-2 block px-4 text-sm text-muted">No macros yet</span>
        )}

        {items.length ? (
          <span className="mt-3 grid grid-cols-3 gap-2 px-3">
            {items.map((it, n) => (
              <ItemTile key={`${it.name}-${n}`} item={it} />
            ))}
          </span>
        ) : editable ? (
          <span className="mt-2 block px-4 text-center text-xs text-muted">Tap to split it into foods</span>
        ) : null}
      </button>
      {children}
    </li>
  );
}

const field = `mt-1 ${inputClass} font-mono`;

function ItemEditor({
  draft,
  open,
  onToggle,
  onChange,
  onRemove,
  canRemove,
  invalid,
}: {
  draft: ItemDraft;
  open: boolean;
  onToggle: () => void;
  onChange: (d: ItemDraft) => void;
  onRemove: () => void;
  canRemove: boolean;
  invalid: boolean;
}) {
  const set = (k: keyof ItemDraft) => (e: ChangeEvent<HTMLInputElement>) => onChange({ ...draft, [k]: e.target.value });
  const id = `item-${draft.key}`;
  return (
    <li className={`rounded-lg border ${open ? "border-2 border-accent" : invalid ? "border-danger" : "border-line"}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={id}
        className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{draft.name.trim() || "New item"}</span>
          <span className="block truncate text-xs text-muted">
            {[draft.amount.trim(), `P ${draft.protein || 0}`, `C ${draft.carbs || 0}`, `F ${draft.fat || 0}`].filter(Boolean).join(" · ")}
          </span>
        </span>
        <span className="shrink-0 font-mono font-medium">{draft.calories || "0"}</span>
        <ChevronDown aria-hidden size={18} className={`shrink-0 text-muted transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div id={id} className="flex flex-col gap-2 px-3 pb-3">
          <label className="text-sm text-muted">
            Food
            <input className={`mt-1 ${inputClass}`} value={draft.name} maxLength={60} onChange={set("name")} />
          </label>
          <div className="grid grid-cols-[1.4fr_1fr] gap-2">
            <label className="text-sm text-muted">
              Amount
              <input
                className={`mt-1 ${inputClass}`}
                value={draft.amount}
                maxLength={30}
                placeholder="1 bowl"
                onChange={(e) => onChange(scaleOnAmount(draft, e.target.value))}
              />
            </label>
            <label className="text-sm text-muted">
              kcal
              <input className={field} inputMode="numeric" value={draft.calories} onChange={set("calories")} />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {MACROS.map((m) => (
              <label key={m.key} className="text-sm text-muted">
                <span className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={`size-2 rounded-full ${m.bg}`} />
                  {m.label} g
                </span>
                <input className={field} inputMode="decimal" value={draft[m.key]} onChange={set(m.key)} />
              </label>
            ))}
          </div>
          <p className="text-xs text-muted">Change the number in the amount and the rest follows.</p>
          {canRemove ? (
            <button type="button" onClick={onRemove} className={`self-start ${dangerLinkClass}`}>
              <Trash2 aria-hidden size={16} strokeWidth={1.75} />
              Remove {draft.name.trim() || "item"}
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** Sheet to fix a meal food by food; the meal's total follows the items. */
export function MealItemsSheet({
  entry,
  title,
  photoUrl,
  onSave,
  onRemove,
  onClose,
}: {
  entry: FoodEntry;
  title: string;
  photoUrl?: string | undefined;
  /** Items always; the meal only when it changed. */
  onSave: (patch: { items: FoodItem[]; meal?: Meal }) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [drafts, setDrafts] = useState(() => draftsFor(entry, title));
  const [openKey, setOpenKey] = useState<string | null>(() => (drafts.length === 1 ? drafts[0]!.key : null));
  const [meal, setMeal] = useState<Meal>(entry.meal);
  const [error, setError] = useState<{ text: string; key?: string } | null>(null);
  const total = draftTotal(drafts);

  function update(d: ItemDraft) {
    setDrafts((list) => list.map((x) => (x.key === d.key ? d : x)));
    setError(null);
  }
  function add() {
    const d = emptyDraft();
    setDrafts((list) => [...list, d]);
    setOpenKey(d.key);
  }
  function save() {
    const r = parseDrafts(drafts);
    if (!r.ok) {
      setError({ text: r.error, ...(r.key ? { key: r.key } : {}) });
      if (r.key) setOpenKey(r.key);
      return;
    }
    onSave(meal === entry.meal ? { items: r.items } : { items: r.items, meal });
  }

  return (
    <BottomSheet
      open
      onClose={onClose}
      label={`Fix the numbers for ${title}`}
      header={
        <div className="flex items-center gap-3">
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
            <img src={photoUrl} alt="" className="size-11 shrink-0 rounded-md object-cover" />
          ) : null}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold">Fix the numbers</h2>
            <p className="truncate text-xs text-muted">
              {MEAL_LABEL[meal]} · tap a food to change it
            </p>
          </div>
          <SheetClose />
        </div>
      }
      footer={
        <div className="flex flex-col gap-2">
          {error ? (
            <p role="alert" className={noticeErrorClass}>
              {error.text}
            </p>
          ) : null}
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="text-muted">New total</span>
            <span className="flex items-baseline gap-2.5">
              {MACROS.map((m) => (
                <span key={m.key} className={`whitespace-nowrap ${m.text}`}>
                  {m.short} {total.macros[m.key]}
                </span>
              ))}
              <span className="font-mono text-lg font-medium">{fmt(total.calories)} kcal</span>
            </span>
          </div>
          <button type="button" onClick={save} className={`min-h-12 w-full text-base ${buttonClass}`}>
            Save changes
          </button>
        </div>
      }
    >
      <ul className="flex flex-col gap-2">
        {drafts.map((d) => (
          <ItemEditor
            key={d.key}
            draft={d}
            open={openKey === d.key}
            invalid={error?.key === d.key}
            onToggle={() => setOpenKey(openKey === d.key ? null : d.key)}
            onChange={update}
            canRemove={drafts.length > 1}
            onRemove={() => setDrafts((list) => list.filter((x) => x.key !== d.key))}
          />
        ))}
      </ul>
      <button type="button" onClick={add} className="mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 text-sm font-medium text-ink-2">
        <Plus aria-hidden size={16} strokeWidth={1.75} />
        Add a food
      </button>
      <div className="mt-3 flex items-center justify-center gap-4 border-t border-line pt-3">
        <label className="flex items-center gap-2 text-sm text-muted">
          Meal
          <select value={meal} onChange={(e) => setMeal(e.target.value as Meal)} className={`w-auto ${inputClass}`}>
            {MEALS.map((meal) => (
              <option key={meal} value={meal}>
                {MEAL_LABEL[meal]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={onRemove} className={dangerLinkClass}>
          Remove meal
        </button>
      </div>
    </BottomSheet>
  );
}
