import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { AiKeyStatusSchema } from "@calci/shared";
import { AiKeyService } from "../lib/ai-key";
import { getCaller } from "../lib/auth";
import type { Deps } from "../lib/deps";
import { ok } from "../lib/http";

/** GET /me/ai-key (feature 043): whether the caller has an AI key and since when, never the key. */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  return ok(AiKeyStatusSchema.parse(await new AiKeyService(deps.credentials, deps.now).status(caller.userId)));
}
