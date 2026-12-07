import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { ProgramCardResponseSchema } from "@calci/shared";
import { getCaller } from "../lib/auth";
import type { Deps } from "../lib/deps";
import { apiError, ok } from "../lib/http";
import { loadProgramCard } from "../lib/program";

/**
 * GET /squad/program?id= (feature 027): the program card, the squad row (visible members only; counts include hidden
 * members) and the caller's own block. Served by `squad-raids`. Never logs goals, weights or names.
 */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  const id = event.queryStringParameters?.id;
  const card = await loadProgramCard(caller, id && id.length <= 40 ? id : undefined, deps);
  if (card === "not_found") return apiError(404, "NOT_FOUND", "Program not found");
  return ok(ProgramCardResponseSchema.parse(card));
}
