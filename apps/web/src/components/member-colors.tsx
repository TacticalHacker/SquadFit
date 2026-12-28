"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { MemberColors, NO_MEMBER_COLORS } from "@/lib/member-color";

/**
 * Feature 045: hands a page's `MemberColors` to the avatars and raid bars under it. Without a provider every lookup
 * is null and components keep their previous colours, so a screen opts in by wrapping itself.
 */
const Ctx = createContext<MemberColors>(NO_MEMBER_COLORS);

export function MemberColorsProvider({ value, children }: { value: MemberColors; children: ReactNode }) {
  return <Ctx value={value}>{children}</Ctx>;
}

export const useMemberColors = (): MemberColors => useContext(Ctx);

/**
 * For a server page: takes the roster as plain ids (a class instance can't cross from the server) and builds the
 * `MemberColors` here. Pass only members visible on the leaderboard (e.g. `GET /squad/pulse` members).
 */
export function RosterColorsProvider({ roster, children }: { roster: readonly string[]; children: ReactNode }) {
  // Keyed on the roster's contents, so it is rebuilt only when the members change, not on every render.
  const key = roster.join(",");
  const colors = useMemo(() => new MemberColors(key === "" ? [] : key.split(",")), [key]);
  return <MemberColorsProvider value={colors}>{children}</MemberColorsProvider>;
}
