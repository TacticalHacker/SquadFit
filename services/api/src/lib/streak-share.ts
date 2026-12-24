import { PUBLIC_STREAK_CACHE_SECONDS, PublicStreakSchema, localDate, type PublicStreak } from "@calci/shared";
import { generateStreakShareId, hashToken, parseStreakShareId } from "@calci/shared/ai-credential";
import { consoleLineLogger, type LineLogger } from "./lab-reports";
import type { ProfileRepo } from "./profile-repo";
import type { SquadRepo } from "./squad-repo";
import { streakOf } from "./squad-view";
import type { StreakShareRepo } from "./streak-share-repo";

/**
 * Feature 040: a member's public streak, for a phone widget. The member turns a share link on (MCP), and anyone holding
 * the link's random `sfs_` id may read exactly `PublicStreakSchema`: the streak in workout days and the latest workout
 * date. Constitution VI 2.14.0.
 *
 * Log lines start with `[streak-share]` (owner actions) or `[public-streak]` (anonymous reads) and wrap every dynamic
 * value in [ ]. A link is named only by the first 8 hex characters of its hash ("ref"), never the id itself; user ids,
 * names and streak figures are never logged.
 */

/** First 8 hex characters of a share hash: enough to follow one link through CloudWatch, useless to read it. */
export const shareRef = (shareHash: string) => shareHash.slice(0, 8);

export interface StreakShareStatus {
  on: boolean;
  createdAt: string | null;
  lastUsedAt: string | null;
}

/** The owner's side: turn the link on (or replace it), turn it off, read its status. Always the caller's own. */
export class StreakShareService {
  constructor(
    private readonly shares: StreakShareRepo,
    private readonly now: () => Date,
    private readonly log: LineLogger = consoleLineLogger,
  ) {}

  /** Make a new link; any earlier link stops working. Returns the id: the only time it exists outside the widget. */
  async turnOn(userId: string): Promise<{ shareId: string; createdAt: string; replaced: boolean }> {
    const started = Date.now();
    const previous = await this.shares.get(userId);
    const shareId = generateStreakShareId();
    const shareHash = hashToken(shareId);
    const createdAt = this.now().toISOString();
    await this.shares.issue(userId, shareHash, createdAt);
    this.log.info(`[streak-share] turned on share [${shareRef(shareHash)}] replaced [${previous ? 1 : 0}] link in [${Date.now() - started}]ms`);
    return { shareId, createdAt, replaced: previous !== null };
  }

  /** Idempotent; returns whether a link was on. */
  async turnOff(userId: string): Promise<boolean> {
    const started = Date.now();
    const previous = await this.shares.get(userId);
    await this.shares.revoke(userId);
    this.log.info(`[streak-share] turned off [${previous ? 1 : 0}] link in [${Date.now() - started}]ms`);
    return previous !== null;
  }

  async status(userId: string): Promise<StreakShareStatus> {
    const share = await this.shares.get(userId);
    return { on: share !== null, createdAt: share?.createdAt ?? null, lastUsedAt: share?.lastUsedAt ?? null };
  }
}

export type PublicStreakRead = { found: true; streak: PublicStreak; fromCache: boolean } | { found: false };

/**
 * The anonymous read. Found links are kept in memory for `PUBLIC_STREAK_CACHE_SECONDS`, so a widget refreshing often
 * costs one table read per container per 5 minutes; a link turned off may therefore keep answering for up to that long.
 * Unknown ids are never cached (they would let anyone grow the map).
 */
export class PublicStreakService {
  private readonly cache = new Map<string, { streak: PublicStreak; expiresAtMs: number }>();

  constructor(
    private readonly shares: StreakShareRepo,
    private readonly profiles: ProfileRepo,
    private readonly squad: SquadRepo,
    private readonly now: () => Date,
    private readonly log: LineLogger = consoleLineLogger,
    private readonly ttlMs: number = PUBLIC_STREAK_CACHE_SECONDS * 1000,
  ) {}

  async read(rawShareId: string | undefined): Promise<PublicStreakRead> {
    const started = Date.now();
    const shareId = parseStreakShareId(rawShareId);
    if (!shareId) {
      this.log.info(`[public-streak] refused [malformed] share id in [${Date.now() - started}]ms`);
      return { found: false };
    }
    const shareHash = hashToken(shareId);
    const ref = shareRef(shareHash);
    const nowMs = this.now().getTime();

    const cached = this.cache.get(shareHash);
    if (cached && cached.expiresAtMs > nowMs) {
      this.log.info(`[public-streak] served share [${ref}] from [cache] in [${Date.now() - started}]ms`);
      return { found: true, streak: cached.streak, fromCache: true };
    }
    this.cache.delete(shareHash);

    const userId = await this.shares.findUserId(shareHash);
    const profile = userId ? await this.profiles.get(userId) : null;
    if (!userId || !profile) {
      this.log.info(`[public-streak] refused [unknown] share [${ref}] in [${Date.now() - started}]ms`);
      return { found: false };
    }

    const stats = await this.squad.getStats(userId);
    const today = localDate(this.now(), profile.timezone);
    const streak = PublicStreakSchema.parse({
      streak: streakOf(profile, stats, today).currentDays,
      lastWorkoutDate: stats?.lastWorkoutDate ?? null,
    });
    this.cache.set(shareHash, { streak, expiresAtMs: nowMs + this.ttlMs });

    try {
      await this.shares.touch(userId, this.now().toISOString());
    } catch (err) {
      // The read already succeeded; "last used" is only a hint for the owner.
      this.log.error(`[public-streak] touch failed for share [${ref}] with [${err instanceof Error ? err.name : "unknown"}]`);
    }
    this.log.info(`[public-streak] served share [${ref}] from [table] in [${Date.now() - started}]ms`);
    return { found: true, streak, fromCache: false };
  }
}
