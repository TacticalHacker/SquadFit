import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { LabResultsSchema, MARKER_CATALOGUE } from "@calci/shared";
import { getCaller } from "../lib/auth";
import type { Deps } from "../lib/deps";
import { ok } from "../lib/http";
import { LabReportService } from "../lib/lab-reports";

/** GET /me/lab-results (feature 044): the caller's own blood test results. Takes no member id. */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  const { summary } = await new LabReportService(deps.labReports, MARKER_CATALOGUE, deps.now).read(caller.userId, {});
  return ok(LabResultsSchema.parse(summary));
}
