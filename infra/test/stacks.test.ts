import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { describe, expect, it } from "vitest";
import { ApiStack } from "../lib/api-stack";
import { AuthStack } from "../lib/auth-stack";
import { getStageConfig } from "../lib/config";
import { DataStack } from "../lib/data-stack";

describe("stacks", () => {
  const app = new App();
  const config = getStageConfig("dev");
  const data = new DataStack(app, "Data", { config });
  const auth = new AuthStack(app, "Auth", { config });
  const api = new ApiStack(app, "Api", {
    config,
    table: data.table,
    avatarBucket: data.avatarBucket,
    userPool: auth.userPool,
    userPoolClient: auth.userPoolClient,
  });
  const dataT = Template.fromStack(data);
  const authT = Template.fromStack(auth);
  const apiT = Template.fromStack(api);

  it("creates an on-demand single table with pk/sk", () => {
    dataT.hasResourceProperties("AWS::DynamoDB::GlobalTable", {
      KeySchema: [
        { AttributeName: "pk", KeyType: "HASH" },
        { AttributeName: "sk", KeyType: "RANGE" },
      ],
      BillingMode: "PAY_PER_REQUEST",
    });
  });

  it("keeps the avatar bucket private and encrypted", () => {
    dataT.hasResourceProperties("AWS::S3::Bucket", {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
      BucketEncryption: Match.anyValue(),
    });
  });

  it("user pool: no self sign-up, case-insensitive, min password 8", () => {
    authT.hasResourceProperties("AWS::Cognito::UserPool", {
      AdminCreateUserConfig: Match.objectLike({ AllowAdminCreateUserOnly: true }),
      UsernameConfiguration: { CaseSensitive: false },
      Policies: {
        PasswordPolicy: Match.objectLike({
          MinimumLength: 8,
          RequireLowercase: false,
          RequireUppercase: false,
          RequireNumbers: false,
          RequireSymbols: false,
        }),
      },
    });
  });

  it("user pool client: password auth, no secret, no user-existence leaks, 365d refresh", () => {
    authT.hasResourceProperties("AWS::Cognito::UserPoolClient", {
      ExplicitAuthFlows: Match.arrayWith(["ALLOW_USER_PASSWORD_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"]),
      GenerateSecret: false,
      PreventUserExistenceErrors: "ENABLED",
      EnableTokenRevocation: true,
      RefreshTokenValidity: 365 * 24 * 60,
      AccessTokenValidity: 60,
    });
  });

  it("has the admin group (feature 015)", () => {
    authT.hasResourceProperties("AWS::Cognito::UserPoolGroup", { GroupName: "admin" });
  });

  it("exposes the expected routes", () => {
    for (const key of ["GET /me", "PUT /me/profile", "PUT /me/avatar", "DELETE /me/avatar",
      "GET /workouts", "GET /workouts/summary", "PUT /workouts/entries/{date}/{workoutId}",
      "DELETE /workouts/entries/{date}/{workoutId}", "POST /workouts/custom", "PUT /workouts/custom/{workoutId}",
      "DELETE /workouts/custom/{workoutId}",
      "GET /food", "GET /food/recent", "POST /food/entries/{date}", "PUT /food/entries/{date}/{entryId}",
      "DELETE /food/entries/{date}/{entryId}", "GET /food/foods", "POST /food/foods", "PUT /food/foods/{foodId}",
      "DELETE /food/foods/{foodId}", "GET /coach-note", "ANY /mcp", "POST /food/photos/{date}",
      "GET /workouts/gym", "PUT /workouts/gym/entries/{date}/{exerciseId}", "DELETE /workouts/gym/entries/{date}/{exerciseId}",
      "POST /workouts/gym/exercises", "PUT /workouts/gym/exercises/{exerciseId}", "DELETE /workouts/gym/exercises/{exerciseId}",
      "PUT /coach-note/{date}/actions/{index}", "ANY /mcp/{key}", "GET /public/pulse", "POST /public/waitlist",
      "PUT /me/squad", "PUT /workouts/gym/entries/{date}/{exerciseId}/confirm", "GET /squad/league", "GET /squad/hall-of-fame", "GET /squad/feed",
      "PUT /squad/feed/{id}/reactions/{type}", "DELETE /squad/feed/{id}/reactions/{type}", "PUT /me/targets",
      "POST /integrations/activity", "GET /me/health-sync", "POST /me/health-token", "DELETE /me/health-token", "PUT /me/steps",
      "GET /admin/exercises", "POST /admin/exercises", "PUT /admin/exercises/{exerciseId}", "POST /admin/exercises/{exerciseId}/merge", "POST /admin/users",
      "GET /me/share/{date}", "PUT /squad/posts/{date}", "DELETE /squad/posts/{date}",
      "GET /me/weight", "POST /me/weight", "DELETE /me/weight/{date}/{entryId}",
      "GET /squad/program", "PUT /me/program", "GET /admin/programs", "POST /admin/programs", "PUT /admin/programs/{programId}",
      "GET /squad/wrapped", "GET /me/ai-key", "POST /me/ai-key", "DELETE /me/ai-key", "GET /me/lab-results"]) {
      apiT.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: key });
    }
  });

  it("protects every route except /mcp, /public/* and /integrations/activity with the JWT authorizer", () => {
    const routes = apiT.findResources("AWS::ApiGatewayV2::Route");
    for (const route of Object.values(routes)) {
      const props = route.Properties as { RouteKey: string; AuthorizationType?: string };
      // /mcp is guarded by the member's bearer key checked in the handler (feature 004, research R2).
      // /public/* serve the landing page: two counts and the rate-limited waitlist (feature 009).
      // /integrations/activity is guarded by the member's Health sync token, checked in the handler (feature 012).
      // GET /public/streak/{shareId} serves only a member's opt-in streak, keyed by a random share id checked in the handler (feature 042).
      if (["ANY /mcp", "ANY /mcp/{key}", "GET /public/pulse", "POST /public/waitlist", "GET /public/streak/{shareId}", "POST /integrations/activity"].includes(props.RouteKey)) expect(props.AuthorizationType).toBe("NONE");
      else expect(props.AuthorizationType, props.RouteKey).toBe("JWT");
    }
  });

  it("serves the API on the custom domain and keeps the execute-api address on", () => {
    apiT.hasResourceProperties("AWS::ApiGatewayV2::DomainName", { DomainName: "squadfit-api.roshansidequest.com" });
    apiT.hasResourceProperties("AWS::CertificateManager::Certificate", { DomainName: "squadfit-api.roshansidequest.com", ValidationMethod: "DNS" });
    apiT.resourceCountIs("AWS::ApiGatewayV2::ApiMapping", 1);
    const [http] = Object.values(apiT.findResources("AWS::ApiGatewayV2::Api"));
    expect(http?.Properties.DisableExecuteApiEndpoint).not.toBe(true);
    apiT.hasOutput("ApiUrl", { Value: "https://squadfit-api.roshansidequest.com" });
  });

  it("stays within CloudFormation's 500-resource limit (412: 398 after the Dec 2026 cleanup, +1 for feature 038, +6 for feature 042, +6 for feature 043, +1 for feature 044)", () => {
    expect(Object.keys(apiT.toJSON().Resources).length).toBeLessThanOrEqual(500);
  });

  it("throttles the public streak route at the gateway, after the route exists (feature 042)", () => {
    const stages = Object.values(apiT.findResources("AWS::ApiGatewayV2::Stage"));
    expect(stages).toHaveLength(1);
    const stage = stages[0]!;
    expect(stage.Properties.RouteSettings).toEqual({
      "GET /public/streak/{shareId}": { ThrottlingBurstLimit: 10, ThrottlingRateLimit: 5 },
    });
    const routes = apiT.findResources("AWS::ApiGatewayV2::Route", { Properties: { RouteKey: "GET /public/streak/{shareId}" } });
    expect(Object.keys(routes)).toHaveLength(1);
    expect(stage.DependsOn).toEqual(expect.arrayContaining(Object.keys(routes)));
  });

  it("never opens Wrapped early: dev is the live app (feature 038)", () => {
    expect(getStageConfig("dev").wrappedOpensOn).toBeUndefined();
    expect(getStageConfig("prod").wrappedOpensOn).toBeUndefined();
    const functions = Object.entries(apiT.findResources("AWS::Lambda::Function"));
    const overridden = functions.filter(([, fn]) => fn.Properties.Environment?.Variables?.WRAPPED_OPENS_ON !== undefined);
    expect(overridden).toEqual([]);
  });

  it("every function logs to the one shared API log group, kept two weeks", () => {
    const groups = Object.entries(apiT.findResources("AWS::Logs::LogGroup"));
    expect(groups).toHaveLength(1);
    const [groupId, group] = groups[0]!;
    expect(group.Properties.RetentionInDays).toBe(14);
    for (const fn of Object.values(apiT.findResources("AWS::Lambda::Function"))) {
      expect(fn.Properties.LoggingConfig?.LogGroup).toEqual({ Ref: groupId });
    }
  });

  it("extra routes on a function reuse its integration and its one API-scoped invoke permission", () => {
    const count = (type: string) => Object.keys(apiT.findResources(type)).length;
    const fns = count("AWS::Lambda::Function");
    expect(count("AWS::ApiGatewayV2::Integration")).toBe(fns);
    expect(count("AWS::Lambda::Permission")).toBe(fns);
    expect(count("AWS::ApiGatewayV2::Route")).toBeGreaterThan(fns);
  });

  it("has no CORS configuration (only the Next.js server calls the API)", () => {
    const apis = apiT.findResources("AWS::ApiGatewayV2::Api");
    for (const a of Object.values(apis)) expect(a.Properties.CorsConfiguration).toBeUndefined();
  });

  it("expires rate-limit counters with a ttl attribute and exposes the table name", () => {
    dataT.hasResourceProperties("AWS::DynamoDB::GlobalTable", {
      TimeToLiveSpecification: { AttributeName: "ttl", Enabled: true },
    });
    expect(Object.keys(dataT.findOutputs("TableName"))).toHaveLength(1);
  });

  it("the MCP function can read and write the table but not the avatar bucket", () => {
    // Each function has its own role; its policy references the role id (least privilege per function).
    const policies = Object.values(apiT.findResources("AWS::IAM::Policy"));
    const json = JSON.stringify(policies.filter((p) => JSON.stringify(p).includes("mcpFnServiceRole")));
    expect(json).toContain("dynamodb:PutItem");
    expect(json).toContain("dynamodb:UpdateItem");
    // It may read food photos (feature 005) but has no other bucket access: no writes or deletes.
    expect(json).not.toContain("s3:PutObject");
    expect(json).not.toContain("s3:DeleteObject");
  });

  it("only admin-user-post may call Cognito, and only AdminCreateUser (feature 015)", () => {
    const policies = Object.values(apiT.findResources("AWS::IAM::Policy"));
    const withCognito = policies.filter((p) => JSON.stringify(p).includes("cognito-idp:"));
    expect(withCognito).toHaveLength(1);
    const json = JSON.stringify(withCognito[0]);
    expect(json).toContain("adminuserpostFnServiceRole");
    expect(json.match(/cognito-idp:[A-Za-z]+/g)).toEqual(["cognito-idp:AdminCreateUser"]);
  });

  it("gym-get reads the table and its indexes but cannot write; gym mutations can write (feature 006)", () => {
    const policies = Object.values(apiT.findResources("AWS::IAM::Policy"));
    const forRole = (role: string) => JSON.stringify(policies.filter((p) => JSON.stringify(p).includes(role)));
    const get = forRole("gymgetFnServiceRole");
    expect(get).toContain("dynamodb:Query");
    expect(get).toContain("/index/*");
    expect(get).not.toContain("dynamodb:PutItem");
    expect(get).not.toContain("s3:");
    for (const role of ["gymentryputFnServiceRole", "gymentrydeleteFnServiceRole", "gymexercisepostFnServiceRole"]) {
      expect(forRole(role), role).toContain("dynamodb:PutItem");
      // Feature 016: entry writes may only delete a posted day's photo when the day stops being a workout day.
      const s3 = forRole(role).match(/"s3:[A-Za-z*]+"/g) ?? [];
      expect(s3.every((a) => a.startsWith('"s3:DeleteObject')), role).toBe(true);
    }
  });

  it("anonymous public functions: pulse is read-only, waitlist can write; neither touches the bucket (feature 009)", () => {
    const policies = Object.values(apiT.findResources("AWS::IAM::Policy"));
    const forRole = (role: string) => JSON.stringify(policies.filter((p) => JSON.stringify(p).includes(role)));
    const pulse = forRole("publicpulsegetFnServiceRole");
    expect(pulse).toContain("dynamodb:Query");
    expect(pulse).not.toContain("dynamodb:PutItem");
    expect(pulse).not.toContain("s3:");
    const waitlist = forRole("publicwaitlistpostFnServiceRole");
    expect(waitlist).toContain("dynamodb:PutItem");
    expect(waitlist).not.toContain("s3:");
  });

  it("coach-action-put can update the table but has no bucket access (feature 007)", () => {
    const policies = Object.values(apiT.findResources("AWS::IAM::Policy"));
    const json = JSON.stringify(policies.filter((p) => JSON.stringify(p).includes("coachactionputFnServiceRole")));
    expect(json).toContain("dynamodb:UpdateItem");
    expect(json).not.toContain("s3:");
  });

  it("scopes food photo access to the food-photos/ prefix per function (feature 005)", () => {
    const policies = Object.values(apiT.findResources("AWS::IAM::Policy"));
    const forRole = (role: string) => JSON.stringify(policies.filter((p) => JSON.stringify(p).includes(role)));
    // Photo upload: write and delete, only under the prefix.
    const post = forRole("foodphotopostFnServiceRole");
    expect(post).toContain("s3:PutObject");
    expect(post).toContain("s3:DeleteObject");
    expect(post).toContain("/food-photos/*");
    // Day views and the MCP server can read photos but never write or delete them.
    for (const role of ["foodgetFnServiceRole", "mcpFnServiceRole"]) {
      const json = forRole(role);
      expect(json, role).toContain("s3:GetObject");
      expect(json, role).toContain("/food-photos/*");
      expect(json, role).not.toContain("s3:PutObject");
      expect(json, role).not.toContain("s3:DeleteObject");
    }
  });

  it("scopes share photos to share-photos/: only posting writes, the feed reads, entry writes may delete (feature 016)", () => {
    const policies = Object.values(apiT.findResources("AWS::IAM::Policy"));
    const forRole = (role: string) => JSON.stringify(policies.filter((p) => JSON.stringify(p).includes(role)));
    expect(forRole("squadpostputFnServiceRole")).toContain("s3:PutObject");
    expect(forRole("squadpostputFnServiceRole")).toContain("/share-photos/*");
    expect(forRole("squadfeedgetFnServiceRole")).toContain("/share-photos/*");
    expect(forRole("squadfeedgetFnServiceRole")).not.toContain("s3:PutObject");
    const del = forRole("gymentrydeleteFnServiceRole");
    expect(del).toContain("s3:DeleteObject");
    expect(del).not.toContain("s3:PutObject");
    expect(forRole("mesharegetFnServiceRole")).not.toContain("s3:");
  });

  it("runs on Node 24 / arm64", () => {
    apiT.hasResourceProperties("AWS::Lambda::Function", {
      Runtime: Match.stringLikeRegexp("nodejs24"),
      Architectures: ["arm64"],
    });
  });

  it("rejects unknown stages", () => {
    expect(() => getStageConfig("staging")).toThrow();
  });
});
