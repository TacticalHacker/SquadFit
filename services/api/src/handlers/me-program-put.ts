import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { ProgramCardResponseSchema, ProgramMeRequestSchema } from "@calci/shared";
import { getCaller } from "../lib/auth";
import type { Deps } from "../lib/deps";
import { apiError, ok, parseBody } from "../lib/http";
import { applyProgramAction, loadProgramCard } from "../lib/program";

/** PUT /me/program (feature 027): join (with a private goal), change goal, or leave. Served by `squad-raids`. */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  const parsed = parseBody(event.body, ProgramMeRequestSchema);
  if (!parsed.ok) return parsed.response;
  const result = await applyProgramAction(caller.userId, parsed.data, deps);
  if (!result.ok) return result.response;
  const card = await loadProgramCard(caller, parsed.data.programId, deps);
  if (card === "not_found") return apiError(404, "NOT_FOUND", "Program not found");
  return ok(ProgramCardResponseSchema.parse(card));
}
