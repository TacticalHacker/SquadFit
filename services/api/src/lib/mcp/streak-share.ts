import { PUBLIC_STREAK_CACHE_SECONDS } from "@calci/shared";
import { StreakShareService } from "../streak-share";
import type { z } from "zod";
import type { Tool, ToolContext, ToolResult } from "./types";

/**
 * Feature 040: the member turns their public streak link on, replaces it or turns it off through their AI agent.
 * Tools never take a user id. The link is shown only in the reply that makes it (only its hash is stored).
 */

/** Builds the service for one call from the call's dependencies. */
export class StreakShareServiceFactory {
  forContext(ctx: ToolContext): StreakShareService {
    return new StreakShareService(ctx.deps.streakShares, ctx.deps.now);
  }
}

/** The widget URL for a share id; the path alone when the API's origin is unknown. */
export class StreakShareLinks {
  url(shareId: string, apiOrigin: string | undefined): string {
    return `${apiOrigin ?? ""}/public/streak/${shareId}`;
  }
}

const minutes = PUBLIC_STREAK_CACHE_SECONDS / 60;

export class ShareStreakTool implements Tool {
  readonly name = "share_streak";
  readonly shape: z.ZodRawShape = {};
  readonly annotations = { title: "Share streak link", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
  readonly description =
    "Turns on the member's public streak link for a phone widget, or replaces it with a new one (the old link stops working). " +
    "Anyone with the link can read exactly two things: the member's current streak in workout days and their latest workout date; no name or other data. " +
    "Only when the member asks. The link is shown only in this reply, so give it to the member in full; SquadFit can't show it again (they can make a new one).";

  constructor(
    private readonly services: StreakShareServiceFactory,
    private readonly links: StreakShareLinks,
  ) {}

  async run(_args: unknown, ctx: ToolContext): Promise<ToolResult> {
    const { shareId, createdAt, replaced } = await this.services.forContext(ctx).turnOn(ctx.userId);
    return {
      text: JSON.stringify({
        done: replaced ? "New streak link made; the old link no longer works." : "Streak link turned on.",
        url: this.links.url(shareId, ctx.apiOrigin),
        createdAt,
        returns: '{ "streak": <workout days>, "lastWorkoutDate": "YYYY-MM-DD" | null }',
        note: `Readers may cache it for ${minutes} minutes. Keep the link private: anyone with it can read the streak.`,
      }),
    };
  }
}

export class GetStreakShareTool implements Tool {
  readonly name = "get_streak_share";
  readonly shape: z.ZodRawShape = {};
  readonly annotations = { title: "Read streak link status", readOnlyHint: true, openWorldHint: false };
  readonly description =
    "Says whether the member's public streak link is on, when it was made and when a widget last read it. It can't show the link itself; share_streak makes a new one.";

  constructor(private readonly services: StreakShareServiceFactory) {}

  async run(_args: unknown, ctx: ToolContext): Promise<ToolResult> {
    return { text: JSON.stringify(await this.services.forContext(ctx).status(ctx.userId)) };
  }
}

export class StopStreakShareTool implements Tool {
  readonly name = "stop_streak_share";
  readonly shape: z.ZodRawShape = {};
  readonly annotations = { title: "Turn off streak link", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false };
  readonly description = "Turns off the member's public streak link, so widgets using it get 404. Only when the member asks.";

  constructor(private readonly services: StreakShareServiceFactory) {}

  async run(_args: unknown, ctx: ToolContext): Promise<ToolResult> {
    const wasOn = await this.services.forContext(ctx).turnOff(ctx.userId);
    return {
      text: JSON.stringify({
        done: wasOn ? `Streak link turned off. A widget may still show the last streak for up to ${minutes} minutes.` : "The streak link was already off.",
      }),
    };
  }
}

const services = new StreakShareServiceFactory();

export const streakShareTools: readonly Tool[] = [new ShareStreakTool(services, new StreakShareLinks()), new GetStreakShareTool(services), new StopStreakShareTool(services)];
