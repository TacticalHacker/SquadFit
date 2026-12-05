"use client";

import { createContext, useContext, type ReactNode } from "react";
import { NO_LEAGUE_BADGES, type LeagueBadges, type TitleId } from "@calci/shared";

/**
 * Feature 026: who wears last week's crown and which titles each member holds this month, from GET /me once per page.
 * Avatars read it, so the crown shows everywhere a member's avatar does (FR-015).
 */
const Ctx = createContext<LeagueBadges>(NO_LEAGUE_BADGES);

export function LeagueBadgesProvider({ value, children }: { value: LeagueBadges; children: ReactNode }) {
  return <Ctx value={value}>{children}</Ctx>;
}

export const useIsChampion = (userId: string | undefined) => {
  const b = useContext(Ctx);
  return userId !== undefined && b.championId === userId;
};

export const useTitlesOf = (userId: string | undefined): TitleId[] => {
  const b = useContext(Ctx);
  return userId === undefined ? [] : (b.titles.find((t) => t.userId === userId)?.titles ?? []);
};
