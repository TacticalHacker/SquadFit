"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import type { WrappedResponse } from "@calci/shared";
import { Logo } from "@/components/brand";
import { chromeButtonClass } from "@/components/form-bits";
import { WRAPPED_COPY, wrappedProgress } from "@/lib/plain";
import { markWrappedSeen, setRoastChoice, useRoastChoice } from "@/lib/wrapped-flags";
import { CoverCard } from "./cover-card";
import { RaceCard } from "./race-card";
import { NothingToRoast, RoastCard, RoastOptIn } from "./roast-cards";
import { WrappedShare } from "./wrapped-share";
import { YourRaceCard } from "./your-race-card";

type CardId = "cover" | "race" | "your-race" | "roast-intro" | `roast-${number}` | "share";
interface Card {
  id: CardId;
  node: ReactNode;
}

/**
 * Feature 038: the story player. Tap the right two thirds for the next card and the left third to go back (the zones
 * sit under each card's own controls), or use the arrow keys; Escape and ✕ go back to the Squad page, or to the
 * Workouts tab it opened from by itself. Nothing advances by itself.
 */
export function WrappedStory({ data, username, closeHref }: { data: WrappedResponse; username: string; closeHref: string }) {
  const router = useRouter();
  const [current, setCurrent] = useState<CardId>("cover");
  // True when it opened by itself. Closing then replaces it in history, so the phone's Back button doesn't return here.
  const auto = closeHref !== "/squad";
  // Closing an auto-opened story on its cover isn't opening it: the full card and the strip line stay for later. An
  // admin's preview doesn't count either, so their phone still gets the full card on launch day.
  useEffect(() => {
    if (!data.preview && (!auto || current !== "cover")) markWrappedSeen(username);
  }, [data.preview, auto, current, username]);
  // Roasts and the share card need at least one workout day. The choice stays on this phone; "off" sticks.
  const trained = data.you.total >= 1;
  const choice = useRoastChoice(username);
  const roasts = trained && choice === "on";
  /** The roast on the share image: the one shared from, else the first. */
  const [picked, setPicked] = useState(0);

  const turnOff = () => {
    setRoastChoice(username, "off");
    setCurrent("share");
  };

  const cards: Card[] = [
    { id: "cover", node: <CoverCard period={data.period} /> },
    // No race with fewer than two runners: "Your race" then shows your own totals.
    ...(data.race ? [{ id: "race" as const, node: <RaceCard period={data.period} race={data.race} /> }] : []),
    { id: "your-race", node: <YourRaceCard data={data} roastNext={trained && choice === null} /> },
  ];
  if (trained && choice === null) {
    cards.push({
      id: "roast-intro",
      node: (
        <RoastOptIn
          onRoast={() => {
            setRoastChoice(username, "on");
            setCurrent("roast-0");
          }}
          onSkip={turnOff}
        />
      ),
    });
  }
  // With nothing to roast, the one card says so.
  if (roasts && data.roasts.length === 0) {
    cards.push({ id: "roast-0", node: <NothingToRoast onNext={() => setCurrent("share")} onTurnOff={turnOff} /> });
  }
  if (roasts) {
    data.roasts.forEach((roast, i) => {
      cards.push({
        id: `roast-${i}`,
        node: (
          <RoastCard
            roast={roast}
            number={i + 1}
            total={data.roasts.length}
            period={data.period}
            onShare={() => {
              setPicked(i);
              setCurrent("share");
            }}
            onNext={() => setCurrent(i + 1 < data.roasts.length ? `roast-${i + 1}` : "share")}
            onTurnOff={turnOff}
          />
        ),
      });
    });
  }
  if (trained) {
    cards.push({
      id: "share",
      node: (
        <WrappedShare
          data={data}
          roast={roasts ? (data.roasts[picked] ?? data.roasts[0] ?? null) : null}
          onTurnRoastsOn={
            choice === "on"
              ? null
              : () => {
                  setRoastChoice(username, "on");
                  setCurrent("roast-0");
                }
          }
        />
      ),
    });
  }
  const index = Math.max(0, cards.findIndex((c) => c.id === current));
  const go = (to: number) => {
    const card = cards[to];
    if (card) setCurrent(card.id);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The race scrubber uses the arrows itself.
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") go(index + 1);
      else if (e.key === "ArrowLeft") go(index - 1);
      else if (e.key === "Escape") {
        if (auto) router.replace(closeHref);
        else router.push(closeHref);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="mx-auto flex h-full w-full max-w-md flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] select-none">
      <h1 className="sr-only">{WRAPPED_COPY.pageTitle}</h1>
      <div aria-hidden className="flex gap-1 px-4 pt-3">
        {cards.map((card, i) => (
          <span key={card.id} className={`h-[3px] flex-1 rounded-full ${i < index ? "bg-ink-2" : i === index ? "bg-ink" : "bg-line"}`} />
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {wrappedProgress(index + 1, cards.length)}
      </p>
      <div className="flex items-center justify-between px-4">
        <span className="flex items-center gap-2 text-sm font-medium text-ink-2">
          <Logo dark className="h-5 w-auto" />
          {WRAPPED_COPY.header}
        </span>
        <Link href={closeHref} replace={auto} aria-label={WRAPPED_COPY.close} className={`-mr-3 ${chromeButtonClass}`}>
          <X aria-hidden size={20} strokeWidth={1.75} />
        </Link>
      </div>
      <div className="relative min-h-0 flex-1">
        <button type="button" aria-label={WRAPPED_COPY.back} onClick={() => go(index - 1)} className="absolute inset-y-0 left-0 w-1/3" />
        <button type="button" aria-label={WRAPPED_COPY.next} onClick={() => go(index + 1)} className="absolute inset-y-0 right-0 w-2/3" />
        <div
          key={current}
          className="pointer-events-none absolute inset-0 [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_input]:pointer-events-auto"
        >
          {cards[index]?.node}
        </div>
      </div>
    </div>
  );
}
