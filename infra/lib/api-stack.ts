import path from "node:path";
import { fileURLToPath } from "node:url";
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib";
import { CfnStage, DomainName, HttpApi, HttpMethod } from "aws-cdk-lib/aws-apigatewayv2";
import { HttpUserPoolAuthorizer } from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import { Certificate, CertificateValidation } from "aws-cdk-lib/aws-certificatemanager";
import type { IUserPool, IUserPoolClient } from "aws-cdk-lib/aws-cognito";
import type { ITableV2 } from "aws-cdk-lib/aws-dynamodb";
import { Architecture, Runtime } from "aws-cdk-lib/aws-lambda";
import { NodejsFunction, OutputFormat, type NodejsFunctionProps } from "aws-cdk-lib/aws-lambda-nodejs";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import type { IBucket } from "aws-cdk-lib/aws-s3";
import type { Construct } from "constructs";
import type { StageConfig } from "./config";

const here = path.dirname(fileURLToPath(import.meta.url));
const handlersDir = path.resolve(here, "../../services/api/src/handlers");
const repoRoot = path.resolve(here, "../..");

/** Feature 042: the public streak route and its gateway throttle (whole route, all callers together). */
export const PUBLIC_STREAK_PATH = "/public/streak/{shareId}";
export const PUBLIC_STREAK_THROTTLE = { burst: 10, ratePerSecond: 5 } as const;

export interface ApiStackProps extends StackProps {
  config: StageConfig;
  table: ITableV2;
  avatarBucket: IBucket;
  userPool: IUserPool;
  userPoolClient: IUserPoolClient;
}

export class ApiStack extends Stack {
  readonly api: HttpApi;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    // No CDK::Metadata resource: this stack is near CloudFormation's 500-resource limit.
    super(scope, id, { ...props, analyticsReporting: false });
    const { config, table, avatarBucket, userPool, userPoolClient } = props;

    // The first deploy waits here until the certificate's CNAME is in Cloudflare (README, "API custom domain").
    const domain = config.apiDomain
      ? new DomainName(this, "ApiDomain", {
          domainName: config.apiDomain,
          certificate: new Certificate(this, "ApiCertificate", { domainName: config.apiDomain, validation: CertificateValidation.fromDns() }),
        })
      : undefined;

    this.api = new HttpApi(this, "HttpApi", {
      apiName: `calci-${config.stage}`,
      // The execute-api address stays on, so clients connected before the custom domain keep working.
      ...(domain ? { defaultDomainMapping: { domainName: domain } } : {}),
      // No CORS: only the Next.js server calls this API (spec 001 research R3).
    });

    const authorizer = new HttpUserPoolAuthorizer("UserPoolAuthorizer", userPool, {
      userPoolClients: [userPoolClient],
    });

    const fnDefaults: Omit<NodejsFunctionProps, "entry"> = {
      runtime: Runtime.NODEJS_24_X,
      architecture: Architecture.ARM_64,
      memorySize: 1024,
      timeout: Duration.seconds(10),
      projectRoot: repoRoot,
      depsLockFilePath: path.join(repoRoot, "pnpm-lock.yaml"),
      environment: {
        STAGE: config.stage,
        TABLE_NAME: table.tableName,
        AVATAR_BUCKET: avatarBucket.bucketName,
        NODE_OPTIONS: "--enable-source-maps",
      },
      bundling: {
        format: OutputFormat.ESM,
        minify: true,
        sourceMap: true,
        // AWS SDK v3 ships with the Node.js Lambda runtime.
        externalModules: ["@aws-sdk/*"],
        mainFields: ["module", "main"],
        banner: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
      },
    };

    interface RouteOptions {
      /** Require a valid Cognito access token. Default true. */
      auth?: boolean;
      /** Grant write access to the table (default read-only). */
      write?: boolean;
      /** Grant access to the avatar bucket. */
      avatars?: "read" | "readwrite";
      /** Access to food photos (feature 005), limited to the `food-photos/*` prefix of the private bucket. */
      photos?: "read" | "readwrite";
      /**
       * Feature 016: photos posted with a workout day, limited to `share-photos/*`. "delete" is for functions whose
       * entry writes can turn a posted day into a rest day (the stats refresh removes its photo).
       */
      sharePhotos?: "read" | "readwrite" | "delete";
      /** Override the default function size/timeout (the MCP function). */
      memorySize?: number;
      timeoutSeconds?: number;
    }

    // One CloudWatch log group for every function (resource budget). Stream names are
    // `YYYY/MM/DD/<function name>[version]<id>`; for one function use Logs Insights: `filter @logStream like /<name>/`.
    const logGroup = new LogGroup(this, "ApiLogs", {
      logGroupName: `/calci/${config.stage}/api`,
      retention: RetentionDays.TWO_WEEKS,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    /**
     * Resource budget: a routed function costs 5 (function, role, policy, integration, permission) plus 1 per route.
     * Extra routes on the same function reuse its integration (`also`) and its one API-scoped permission.
     */
    const route = (name: string, method: HttpMethod, routePath: string, opts: RouteOptions = {}) => {
      const fn = new NodejsFunction(this, `${name}Fn`, {
        ...fnDefaults,
        entry: path.join(handlersDir, `${name}.ts`),
        ...(opts.memorySize ? { memorySize: opts.memorySize } : {}),
        ...(opts.timeoutSeconds ? { timeout: Duration.seconds(opts.timeoutSeconds) } : {}),
        logGroup,
      });
      if (opts.write) table.grantReadWriteData(fn);
      else table.grantReadData(fn);
      if (opts.avatars === "read") avatarBucket.grantRead(fn);
      if (opts.avatars === "readwrite") avatarBucket.grantReadWrite(fn);
      if (opts.photos === "read") avatarBucket.grantRead(fn, "food-photos/*");
      if (opts.photos === "readwrite") avatarBucket.grantReadWrite(fn, "food-photos/*");
      if (opts.sharePhotos === "read") avatarBucket.grantRead(fn, "share-photos/*");
      if (opts.sharePhotos === "readwrite") avatarBucket.grantReadWrite(fn, "share-photos/*");
      if (opts.sharePhotos === "delete") avatarBucket.grantDelete(fn, "share-photos/*");
      // One Lambda permission per function for this API (not one per route).
      const integration = new HttpLambdaIntegration(`${name}Integration`, fn, { scopePermissionToRoute: false });
      const withAuth = opts.auth === false ? {} : { authorizer };
      const routes = this.api.addRoutes({ path: routePath, methods: [method], integration, ...withAuth });
      /** Serve another route from the same function, integration and auth (1 resource: the route). */
      const also = (m: HttpMethod, p: string) => this.api.addRoutes({ path: p, methods: [m], integration, ...withAuth });
      return { fn, also, routes };
    };

    // Feature 022: the same function serves the notification routes (write: the seen marker).
    const me = route("me-get", HttpMethod.GET, "/me", { avatars: "read", write: true });
    me.also(HttpMethod.GET, "/me/notifications");
    me.also(HttpMethod.PUT, "/me/notifications/seen");
    // Feature 043: members manage their own AI key.
    for (const method of [HttpMethod.GET, HttpMethod.POST, HttpMethod.DELETE]) me.also(method, "/me/ai-key");
    // Feature 044: the member's own lab results.
    me.also(HttpMethod.GET, "/me/lab-results");
    route("me-profile-put", HttpMethod.PUT, "/me/profile", { write: true, avatars: "read" });
    route("me-avatar-put", HttpMethod.PUT, "/me/avatar", { write: true, avatars: "readwrite" });
    route("me-avatar-delete", HttpMethod.DELETE, "/me/avatar", { write: true, avatars: "readwrite" });
    // Workouts (feature 002)
    route("workouts-get", HttpMethod.GET, "/workouts");
    route("workouts-summary-get", HttpMethod.GET, "/workouts/summary");
    route("entry-put", HttpMethod.PUT, "/workouts/entries/{date}/{workoutId}", { write: true, sharePhotos: "delete" });
    route("entry-delete", HttpMethod.DELETE, "/workouts/entries/{date}/{workoutId}", { write: true, sharePhotos: "delete" });
    route("custom-post", HttpMethod.POST, "/workouts/custom", { write: true });
    route("custom-put", HttpMethod.PUT, "/workouts/custom/{workoutId}", { write: true });
    route("custom-delete", HttpMethod.DELETE, "/workouts/custom/{workoutId}", { write: true });
    // Gym logger (feature 006): read-only list (queries gsi1 for "last time"), write-only for mutations.
    route("gym-get", HttpMethod.GET, "/workouts/gym");
    route("gym-entry-put", HttpMethod.PUT, "/workouts/gym/entries/{date}/{exerciseId}", { write: true, sharePhotos: "delete" });
    route("gym-entry-delete", HttpMethod.DELETE, "/workouts/gym/entries/{date}/{exerciseId}", { write: true, sharePhotos: "delete" });
    route("gym-exercise-post", HttpMethod.POST, "/workouts/gym/exercises", { write: true });
    route("gym-exercise-put", HttpMethod.PUT, "/workouts/gym/exercises/{exerciseId}", { write: true });
    route("gym-exercise-delete", HttpMethod.DELETE, "/workouts/gym/exercises/{exerciseId}", { write: true });
    // Squad leaderboard (feature 010): members-only; the boards and feed only read, settings/high-fives/confirm write.
    route("me-squad-put", HttpMethod.PUT, "/me/squad", { write: true });
    route("me-targets-put", HttpMethod.PUT, "/me/targets", { write: true });
    route("gym-entry-confirm-put", HttpMethod.PUT, "/workouts/gym/entries/{date}/{exerciseId}/confirm", { write: true });
    // Feature 013: boards and Hall of Fame replace /squad/leaderboard; reactions replace high-fives.
    route("squad-league-get", HttpMethod.GET, "/squad/league", { avatars: "read", write: true }); // feature 026 replaced GET /squad/boards
    route("squad-hall-of-fame-get", HttpMethod.GET, "/squad/hall-of-fame", { avatars: "read" });
    // Feature 022: "who reacted" joins the feed function.
    route("squad-feed-get", HttpMethod.GET, "/squad/feed", { avatars: "read", sharePhotos: "read" })
      .also(HttpMethod.GET, "/squad/feed/{id}/reactions");
    route("squad-member-get", HttpMethod.GET, "/squad/members/{memberId}", { avatars: "read" });
    route("squad-member-timeline-get", HttpMethod.GET, "/squad/members/{memberId}/timeline", { photos: "read" });
    route("squad-member-day-get", HttpMethod.GET, "/squad/members/{memberId}/days/{date}", { photos: "read" });
    route("squad-today-get", HttpMethod.GET, "/squad/today", { avatars: "read" });
    route("squad-reaction-put", HttpMethod.PUT, "/squad/feed/{id}/reactions/{type}", { write: true });
    route("squad-reaction-delete", HttpMethod.DELETE, "/squad/feed/{id}/reactions/{type}", { write: true });
    // Share a workout day (feature 016): own figures, and posting a day (optional photo under share-photos/).
    route("me-share-get", HttpMethod.GET, "/me/share/{date}");
    route("squad-post-put", HttpMethod.PUT, "/squad/posts/{date}", { write: true, sharePhotos: "readwrite", timeoutSeconds: 15 });
    route("squad-post-delete", HttpMethod.DELETE, "/squad/posts/{date}", { write: true, sharePhotos: "readwrite" });
    // Nutrition (feature 003)
    route("food-get", HttpMethod.GET, "/food", { photos: "read" });
    route("food-recent-get", HttpMethod.GET, "/food/recent");
    route("food-entry-post", HttpMethod.POST, "/food/entries/{date}", { write: true, photos: "read" });
    route("food-entry-put", HttpMethod.PUT, "/food/entries/{date}/{entryId}", { write: true, photos: "read" });
    route("food-entry-delete", HttpMethod.DELETE, "/food/entries/{date}/{entryId}", { write: true, photos: "readwrite" });
    // Photo food log (feature 005): pictures are private objects under food-photos/ in the same bucket.
    route("food-photo-post", HttpMethod.POST, "/food/photos/{date}", { write: true, photos: "readwrite", timeoutSeconds: 15 });
    route("own-foods-get", HttpMethod.GET, "/food/foods");
    route("own-foods-post", HttpMethod.POST, "/food/foods", { write: true });
    route("own-foods-put", HttpMethod.PUT, "/food/foods/{foodId}", { write: true });
    route("own-foods-delete", HttpMethod.DELETE, "/food/foods/{foodId}", { write: true });

    // AI Coach (feature 004). /mcp has no Cognito authorizer: AI clients send the member's bearer key,
    // verified in the handler. ANY so the handler can answer OPTIONS (CORS) and 405.
    route("coach-note-get", HttpMethod.GET, "/coach-note");
    route("coach-action-put", HttpMethod.PUT, "/coach-note/{date}/actions/{index}", { write: true });
    // Feature 008: same function (no authorizer), key in the path for clients that can't send headers (ChatGPT "No authentication").
    route("mcp", HttpMethod.ANY, "/mcp", { auth: false, write: true, photos: "read", timeoutSeconds: 15 })
      .also(HttpMethod.ANY, "/mcp/{key}");

    // Health activity sync (feature 012). /integrations/activity has no Cognito authorizer: an iPhone Shortcut or the
    // Health Auto Export app sends the member's sfh_ Health sync token, verified in the handler (write-only scope).
    route("integrations-activity-post", HttpMethod.POST, "/integrations/activity", { auth: false, write: true });
    route("me-health-sync-get", HttpMethod.GET, "/me/health-sync");
    route("me-health-token-post", HttpMethod.POST, "/me/health-token", { write: true });
    route("me-health-token-delete", HttpMethod.DELETE, "/me/health-token", { write: true });
    route("me-steps-put", HttpMethod.PUT, "/me/steps", { write: true });
    // Bodyweight log (feature 014): owner-only weigh-ins; writes re-sync the profile body weight.
    route("weight-get", HttpMethod.GET, "/me/weight");
    route("weight-post", HttpMethod.POST, "/me/weight", { write: true });
    route("weight-delete", HttpMethod.DELETE, "/me/weight/{date}/{entryId}", { write: true });
    // Squad weight chart (feature 017): opted-in members as kg change only.
    route("squad-weight-get", HttpMethod.GET, "/squad/weight", { avatars: "read" });
    // Exercise admin (feature 015): Cognito-authorized; each handler also requires the "admin" group (403 otherwise).
    route("admin-exercises-get", HttpMethod.GET, "/admin/exercises");
    route("admin-exercise-post", HttpMethod.POST, "/admin/exercises", { write: true });
    route("admin-exercise-put", HttpMethod.PUT, "/admin/exercises/{exerciseId}", { write: true });
    route("admin-exercise-merge-post", HttpMethod.POST, "/admin/exercises/{exerciseId}/merge", { write: true, timeoutSeconds: 60, sharePhotos: "delete" });
    // Story 5: admins create member accounts. The only function with the pool id and a Cognito admin permission,
    // and only AdminCreateUser on this pool (FR-023). No table access is needed beyond the default read.
    const { fn: adminUserFn } = route("admin-user-post", HttpMethod.POST, "/admin/users");
    adminUserFn.addEnvironment("USER_POOL_ID", userPool.userPoolId);
    userPool.grant(adminUserFn, "cognito-idp:AdminCreateUser");
    // Squad volume raid (feature 021). Status comes from the clock, so there is no scheduler. Two functions serve all
    // raid routes (the stack is near CloudFormation's 500-resource limit); each route's logic has its own handler file.
    // Members: GET /squad/raid writes only to repair a missing sticker.
    const squadRaids = route("squad-raids", HttpMethod.GET, "/squad/raid", { write: true, avatars: "read" });
    squadRaids.also(HttpMethod.GET, "/squad/raids");
    // Feature 023: the Workouts squad strip rides on the same function (no new Lambda).
    squadRaids.also(HttpMethod.GET, "/squad/pulse");
    // Feature 027: squad programs ride on the raid functions too (1 resource per route).
    squadRaids.also(HttpMethod.GET, "/squad/program");
    squadRaids.also(HttpMethod.PUT, "/me/program");
    // Feature 038: the year-end story, computed on read.
    squadRaids.also(HttpMethod.GET, "/squad/wrapped");
    if (config.wrappedOpensOn) squadRaids.fn.addEnvironment("WRAPPED_OPENS_ON", config.wrappedOpensOn);
    // Admins (each handler checks the group): create/edit recount members through the stats rebuild when a raid starts now.
    const adminRaids = route("admin-raids", HttpMethod.GET, "/admin/raids", { write: true, timeoutSeconds: 60, sharePhotos: "delete" });
    for (const [method, routePath] of [
      [HttpMethod.GET, "/admin/raids/suggest"],
      [HttpMethod.POST, "/admin/raids"],
      [HttpMethod.PUT, "/admin/raids/{raidId}"],
      [HttpMethod.POST, "/admin/raids/{raidId}/cancel"],
      [HttpMethod.DELETE, "/admin/raids/{raidId}"],
      [HttpMethod.GET, "/admin/programs"],
      [HttpMethod.POST, "/admin/programs"],
      [HttpMethod.PUT, "/admin/programs/{programId}"],
    ] as const) {
      adminRaids.also(method, routePath);
    }

    // Public landing page (feature 009): anonymous, called only by the Next server. Pulse returns two counts
    // (constitution VI); the waitlist is rate-limited and dedupes by email in the handler.
    route("public-pulse-get", HttpMethod.GET, "/public/pulse", { auth: false });
    route("public-waitlist-post", HttpMethod.POST, "/public/waitlist", { auth: false, write: true });
    // Feature 042: a member's opt-in public streak for a phone widget (constitution VI 2.14.0). Anonymous but keyed by a
    // random share id checked in the handler; write only to record "last used". Throttled at the gateway (no extra
    // resource: a route setting on the default stage), so floods never reach the function or the table.
    const publicStreak = route("public-streak-get", HttpMethod.GET, PUBLIC_STREAK_PATH, { auth: false, write: true });
    const stage = this.api.defaultStage?.node.defaultChild as CfnStage | undefined;
    if (stage) {
      stage.addPropertyOverride("RouteSettings", {
        [`GET ${PUBLIC_STREAK_PATH}`]: { ThrottlingBurstLimit: PUBLIC_STREAK_THROTTLE.burst, ThrottlingRateLimit: PUBLIC_STREAK_THROTTLE.ratePerSecond },
      });
      // Route settings name a route key, so the stage must be created after the route.
      for (const r of publicStreak.routes) stage.node.addDependency(r);
    }

    new CfnOutput(this, "ApiUrl", { value: config.apiDomain ? `https://${config.apiDomain}` : this.api.apiEndpoint });
    if (domain) new CfnOutput(this, "ApiDomainTarget", { value: domain.regionalDomainName });
  }
}
