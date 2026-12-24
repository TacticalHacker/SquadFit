import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { AiKeyIssuedSchema } from "@calci/shared";
import { AiKeyService } from "../lib/ai-key";
import { getCaller } from "../lib/auth";
import type { Deps } from "../lib/deps";
import { apiError, json } from "../lib/http";

/** POST /me/ai-key (feature 043): create or replace the caller's AI key. The only response that carries it; never log it. */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  if (!(await deps.profiles.get(caller.userId))) return apiError(409, "PROFILE_REQUIRED", "Complete your profile first");
  return json(201, AiKeyIssuedSchema.parse(await new AiKeyService(deps.credentials, deps.now).issue(caller.userId)));
}
