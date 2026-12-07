import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { AdminProgramListSchema } from "@calci/shared";
import { getCaller, requireAdmin } from "../lib/auth";
import type { Deps } from "../lib/deps";
import { ok } from "../lib/http";
import { listAdminPrograms } from "../lib/program-admin";

/** GET /admin/programs (feature 027): every program incl. drafts, newest start first. Served by `admin-raids`. */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const denied = requireAdmin(getCaller(event));
  if (denied) return denied;
  return ok(AdminProgramListSchema.parse({ programs: await listAdminPrograms(deps) }));
}
