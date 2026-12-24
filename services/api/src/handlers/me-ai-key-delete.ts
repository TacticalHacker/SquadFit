import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { AiKeyService } from "../lib/ai-key";
import { getCaller } from "../lib/auth";
import type { Deps } from "../lib/deps";

/** DELETE /me/ai-key (feature 043): revoke the caller's AI key. Idempotent. */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  await new AiKeyService(deps.credentials, deps.now).revoke(caller.userId);
  return { statusCode: 204 };
}
