import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { getDeps, type Deps } from "../lib/deps";
import { apiError } from "../lib/http";
import { handle as card } from "./squad-raid-get";
import { handle as history } from "./squad-raids-get";
import { handle as pulse } from "./squad-pulse-get";
import { handle as program } from "./squad-program-get";
import { handle as meProgram } from "./me-program-put";
import { handle as wrapped } from "./squad-wrapped-get";

/**
 * Feature 021: one function for the members' raid routes (and feature 023's squad pulse) (the Api stack is near CloudFormation's 500-resource
 * limit). Each route's logic stays in its own handler file.
 */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  switch (event.routeKey) {
    case "GET /squad/raid":
      return card(event, deps);
    case "GET /squad/raids":
      return history(event, deps);
    case "GET /squad/pulse": // feature 023: the Workouts squad strip
      return pulse(event, deps);
    case "GET /squad/program": // feature 027
      return program(event, deps);
    case "PUT /me/program": // feature 027
      return meProgram(event, deps);
    case "GET /squad/wrapped": // feature 038: the year-end story
      return wrapped(event, deps);
    default:
      return apiError(404, "NOT_FOUND", "Not found");
  }
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = (event) => handle(event, getDeps());
