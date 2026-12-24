import type { APIGatewayProxyEventV2 } from "aws-lambda";
import type { SquadStats } from "@calci/shared";

/** Made-up stats: two full weeks before this one and 2 workout days so far this week (Mon 21 Dec 2026). */
export function stats(lastWorkoutDate: string | null = "2026-12-23"): SquadStats {
  return {
    squadId: "global",
    version: 1,
    builtAt: "2026-12-23T12:00:00.000Z",
    seededEventIds: [],
    firstWorkoutDate: "2026-12-07",
    weeks: {
      "2026-12-07": { days: 4, target: 3 },
      "2026-12-14": { days: 3, target: 3 },
      "2026-12-21": { days: 2, target: 3 },
    },
    months: {},
    lifts: {},
    flags: [],
    badges: {},
    lastWorkoutDate,
  };
}

export function streakEvent(shareId: string | undefined): APIGatewayProxyEventV2 {
  return {
    version: "2.0",
    routeKey: "GET /public/streak/{shareId}",
    rawPath: `/public/streak/${shareId ?? ""}`,
    headers: {},
    requestContext: { domainName: "api.example.com", http: { method: "GET", path: `/public/streak/${shareId ?? ""}` } },
    ...(shareId !== undefined ? { pathParameters: { shareId } } : {}),
    isBase64Encoded: false,
  } as unknown as APIGatewayProxyEventV2;
}
