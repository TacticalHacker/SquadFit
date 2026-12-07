import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { AdminProgramResponseSchema, ProgramInputSchema } from "@calci/shared";
import { getCaller, requireAdmin } from "../lib/auth";
import type { Deps } from "../lib/deps";
import { json, parseBody } from "../lib/http";
import { squadToday } from "../lib/program";
import { adminView, createProgram } from "../lib/program-admin";

/** POST /admin/programs (feature 027): create a draft. Served by `admin-raids`. */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  const denied = requireAdmin(caller);
  if (denied) return denied;
  const parsed = parseBody(event.body, ProgramInputSchema);
  if (!parsed.ok) return parsed.response;
  const result = await createProgram(parsed.data, caller.username, deps);
  if (!result.ok) return result.response;
  return json(201, AdminProgramResponseSchema.parse({ program: await adminView(result.program!, await squadToday(deps), deps) }));
}
