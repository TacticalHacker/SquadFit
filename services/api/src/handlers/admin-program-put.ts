import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { AdminProgramActionSchema, AdminProgramResponseSchema } from "@calci/shared";
import { getCaller, requireAdmin } from "../lib/auth";
import type { Deps } from "../lib/deps";
import { ok, parseBody } from "../lib/http";
import { squadToday } from "../lib/program";
import { adminView, updateProgram } from "../lib/program-admin";

/** PUT /admin/programs/{programId} (feature 027): edit | publish | cancel | delete. Served by `admin-raids`. */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  const denied = requireAdmin(caller);
  if (denied) return denied;
  const parsed = parseBody(event.body, AdminProgramActionSchema);
  if (!parsed.ok) return parsed.response;
  const result = await updateProgram(event.pathParameters?.programId ?? "", parsed.data, caller.username, deps);
  if (!result.ok) return result.response;
  if (!result.program) return { statusCode: 204 };
  return ok(AdminProgramResponseSchema.parse({ program: await adminView(result.program, await squadToday(deps), deps) }));
}
