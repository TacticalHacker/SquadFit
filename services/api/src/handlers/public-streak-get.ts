import type { APIGatewayProxyEventV2, APIGatewayProxyHandlerV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { PUBLIC_STREAK_CACHE_SECONDS } from "@calci/shared";
import { getDeps, type Deps } from "../lib/deps";
import { apiError } from "../lib/http";
import { PublicStreakService } from "../lib/streak-share";

/**
 * GET /public/streak/{shareId} (feature 040), no authorizer: the streak a member chose to share, for a phone widget.
 * Exactly `{ streak, lastWorkoutDate }`. Unknown, malformed and turned-off ids all get the same 404. Any origin may read
 * it (a plain GET, no cookies or credentials), and callers may cache it for 5 minutes. API Gateway throttles the route
 * (`api-stack.ts`).
 */
const CORS = { "access-control-allow-origin": "*" } as const;

export async function handle(event: APIGatewayProxyEventV2, _deps: Deps, service: PublicStreakService): Promise<APIGatewayProxyStructuredResultV2> {
  const result = await service.read(event.pathParameters?.shareId);
  if (!result.found) {
    const res = apiError(404, "NOT_FOUND", "No shared streak here") as APIGatewayProxyStructuredResultV2;
    return { ...res, headers: { ...res.headers, ...CORS } };
  }
  return {
    statusCode: 200,
    headers: {
      ...CORS,
      "content-type": "application/json",
      "cache-control": `public, max-age=${PUBLIC_STREAK_CACHE_SECONDS}`,
    },
    body: JSON.stringify(result.streak),
  };
}

let service: PublicStreakService | undefined;

/** One service per warm container, so its 5-minute cache is shared across requests. */
export const handler: APIGatewayProxyHandlerV2 = (event) => {
  const deps = getDeps();
  service ??= new PublicStreakService(deps.streakShares, deps.profiles, deps.squad, deps.now);
  return handle(event, deps, service);
};
