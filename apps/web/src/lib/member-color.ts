/**
 * Feature 045: a colour for each squad friend, so the same person is the same colour wherever they show up (avatar
 * ring, raid bar). Worked out on the phone from the members a page already has, so nothing new is stored or sent.
 *
 * Why a roster and not a hash of the id: with five friends and six colours, a hash gives two people the same colour
 * most of the time. Sorting the visible members' ids and handing out colours in that order keeps them distinct (up to
 * six) and stable between pages that see the same members.
 *
 * Only members visible on the leaderboard ever reach a page's roster, so hidden members never get a colour of their
 * own (constitution VI): they stay in the unnamed "Others" share.
 */

/** How many member colours the theme has (`--member-1` … `--member-6` in globals.css). */
export const MEMBER_COLOR_COUNT = 6;

// Written out in full so Tailwind sees every class name.
const FILL = ["bg-member-1", "bg-member-2", "bg-member-3", "bg-member-4", "bg-member-5", "bg-member-6"] as const;
const BORDER = ["border-member-1", "border-member-2", "border-member-3", "border-member-4", "border-member-5", "border-member-6"] as const;

export class MemberColors {
  private readonly slots: ReadonlyMap<string, number>;

  /** `roster`: the ids of every member the page shows (visible members only), in any order. */
  constructor(roster: readonly string[]) {
    const ids = [...new Set(roster)].sort();
    this.slots = new Map(ids.map((id, i) => [id, i % MEMBER_COLOR_COUNT]));
  }

  /** 0-based colour slot, or null for someone outside the roster (no colour of their own). */
  slotOf(userId: string): number | null {
    return this.slots.get(userId) ?? null;
  }

  /** e.g. "bg-member-3" for a bar segment; null when the member has no colour. */
  fillClass(userId: string): string | null {
    const slot = this.slotOf(userId);
    return slot === null ? null : FILL[slot]!;
  }

  /** e.g. "border-member-3" for an avatar ring; null when the member has no colour. */
  borderClass(userId: string): string | null {
    const slot = this.slotOf(userId);
    return slot === null ? null : BORDER[slot]!;
  }
}

/** No roster on this page: every lookup is null, so components keep their old colours. */
export const NO_MEMBER_COLORS = new MemberColors([]);
