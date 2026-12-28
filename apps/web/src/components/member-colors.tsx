"use client";

import { createContext, useContext, type ReactNode } from "react";
import { NO_MEMBER_COLORS, type MemberColors } from "@/lib/member-color";

/**
 * Feature 045: hands a page's `MemberColors` to the avatars and raid bars under it. Without a provider every lookup
 * is null and components keep their previous colours, so a screen opts in by wrapping itself.
 */
const Ctx = createContext<MemberColors>(NO_MEMBER_COLORS);

export function MemberColorsProvider({ value, children }: { value: MemberColors; children: ReactNode }) {
  return <Ctx value={value}>{children}</Ctx>;
}

export const useMemberColors = (): MemberColors => useContext(Ctx);
