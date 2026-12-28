# SquadFit (Tactical Calories)

Social fitness & nutrition tracker for friend groups: log gym sets between sets, track meals, compete in a weekly
squad league, keep workout-day streaks alive and clear squad raids together.

- **Product requirements:** [docs/prd.md](docs/prd.md)
- **Engineering principles:** [.specify/memory/constitution.md](.specify/memory/constitution.md)

## Screens

The "gym chalkboard" look (feature 045): charcoal and chalk in dark mode, paper and graphite in light mode, lime for
anything you tap, ember orange for streaks and PRs, a colour per friend, and big condensed numbers (Barlow Condensed)
you can read at arm's length. Built phone first, for one hand between sets.

| Workouts | Set logger | Squad | You | Food |
|:-:|:-:|:-:|:-:|:-:|
| <img src="docs/screenshots/workouts.png" alt="Workouts: today's exercises, day tiles and streak" width="160"> | <img src="docs/screenshots/set-logger.png" alt="Set logger: big weight and reps steppers and the Log button" width="160"> | <img src="docs/screenshots/squad.png" alt="Squad: weekly leaderboard with streaks and points" width="160"> | <img src="docs/screenshots/you.png" alt="You: streak card, this week's rings and PRs" width="160"> | <img src="docs/screenshots/food.png" alt="Food: calories left, macro tiles and meals" width="160"> |

- **Workouts:** today's exercises with set counts, a lime button that carries on where you left off, the last 7 days
  and your workout-day streak.
- **Set logger:** one set in focus with 76 px steppers, plate chips, last time and your best, a rest timer, and an
  ember New PR banner (with a buzz and chalk burst) when you beat it.
- **Squad:** the weekly league (points for showing up and beating your own numbers, never kg), the squad raid,
  the feed with reactions, programs and monthly titles.
- **You:** your streak, this week's rings and every PR.
- **Food:** calories left against your target, macros, meals by photo or typed, and an optional fasting tracker.

Screenshots are from the live app in dark mode on a phone-sized window. Other members' names and photos are
blurred, and food numbers are hidden.

## Stack

```
apps/web           Next.js 16 (App Router, Tailwind 4)   → AWS Amplify Hosting
services/api       TypeScript Lambda handlers            → AWS Lambda + API Gateway (HTTP API, JWT-protected)
packages/shared    zod contracts + pure domain logic     → used by web, api
infra              AWS CDK v2 (Data, Auth, Api stacks)   → DynamoDB, S3, Cognito, Lambda, HTTP API
```

## Getting started

```sh
nvm use                       # Node 24
pnpm install
pnpm check                    # typecheck + lint + tests
pnpm dev                      # http://localhost:3000
```

### Deploy the backend (AWS)

```sh
export AWS_PROFILE=...        # credentials for the target account
export CDK_DEFAULT_REGION=ap-south-1   # the app defaults to us-east-1 if unset
pnpm cdk bootstrap            # once per account/region; skip if CDKToolkit already exists there
pnpm deploy:dev               # deploys Calci-dev-Data, -Auth, -Api
```

Note the stack outputs: `ApiUrl` (Api stack) and `UserPoolClientId` (Auth stack).

### Create user accounts (there is no public sign-up)

```sh
pnpm admin create-user alice          # prints a temporary password; send it to Alice privately
pnpm admin reset-password alice       # forgotten password: issues a new temporary password
pnpm admin list-users                 # username, status, created date
pnpm admin ai-key issue alice         # AI client key (shown once) + Cursor/Claude snippets; issuing again rotates it
pnpm admin ai-key revoke alice        # the key stops working immediately
pnpm admin ai-key list                # who has a key (never shows secrets)
# add --stage prod for production
```

On first sign-in the user must choose their own password, then complete their profile.

### Run the frontend locally

Server-only environment variables (nothing is exposed to the browser). Copy `.env.example` to
`apps/web/.env.local`; the same names are set in Amplify (see below):

| Variable | Value |
|---|---|
| `API_URL` | `ApiUrl` stack output |
| `COGNITO_REGION` | AWS region of the Auth stack |
| `COGNITO_CLIENT_ID` | `UserPoolClientId` stack output |

The API has no CORS configuration: only the Next.js server calls it, never the browser.

## Connect your AI agent (MCP)

SquadFit runs an MCP server, so your own AI assistant can read your logs, fix entries, set targets
and post your daily coach note (the Pulse Bar on Workouts). It acts only as you and only edits
today and the 2 previous days.

**1. Get your key.** In the app: Settings → **Connect your AI** → **Create key** (or the operator runs
`pnpm admin ai-key issue <your-username>`). You get an `sfk_...` key once; keep it like a password.
One key per member: a new one replaces it, so every client using the old key must be updated.

**2. Connect a client.** `<ApiUrl>` is the Api stack output (e.g.
`https://squadfit-api.roshansidequest.com`). There are two ways to pass the key:

| Client | Server URL | Key |
|---|---|---|
| Claude Code, Cursor, anything that can send headers | `<ApiUrl>/mcp` | Header `Authorization: Bearer sfk_...` |
| ChatGPT, claude.ai, anything that can't | `<ApiUrl>/mcp/sfk_...` | In the URL, no auth |

### Muse

Settings → **Connect your AI** → **Copy Muse prompt**, paste it into Muse, and enter your key on Muse's
secure page (never in the chat).

### Claude Code

```sh
claude mcp add --transport http squadfit <ApiUrl>/mcp --header "Authorization: Bearer sfk_..."
```

Then in Claude: *"Use squadfit: get my full context and post today's coach note."*

### Claude (web / desktop app)

Settings → **Connectors** → **Add custom connector** → Name `SquadFit`, URL `<ApiUrl>/mcp/sfk_...`,
leave the OAuth fields empty.

### ChatGPT

Use **chatgpt.com in a browser** (paid plan; the phone app can't add servers).

1. **Plugins** → **+** → **Add custom MCP server** (on older layouts: Settings → Apps → Advanced
   settings → turn on **Developer mode** → **Create**).
2. Fill in:

   | Field | Value |
   |---|---|
   | Name | `SquadFit` |
   | MCP Server URL | `<ApiUrl>/mcp/sfk_...` |
   | Authentication | **No authentication** |
   | I trust this application | ticked |

3. In a chat, enable SquadFit and ask: *"Call get_full_context from squadfit."*

### Cursor (`~/.cursor/mcp.json`)

```json
{ "mcpServers": { "squadfit": { "url": "<ApiUrl>/mcp", "headers": { "Authorization": "Bearer sfk_..." } } } }
```

### Check the connection

```sh
curl -s -X POST <ApiUrl>/mcp/sfk_... \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

A tool list means it works; `Invalid or missing access key` means a wrong or rotated key.

**What the agent can do:** `get_full_context`, `get_user_history`, `upsert_workout_log`,
`upsert_food_log`, `update_workout_calories`, `post_overall_coach_note`, `update_user_targets`, and
estimate photo meals (`list_pending_food_photos`, `get_food_photo`, `submit_food_estimate`), and turn
your public streak link on or off (`share_streak`, `get_streak_share`, `stop_streak_share`; see below).
Limit: 60 requests a minute per member, shared across all your clients.

**Turn it into a coach:** paste [docs/ai-coach-instructions.md](docs/ai-coach-instructions.md) into a
Claude or ChatGPT Project's instructions, then say "daily review". It estimates photo meals, fixes
gym calories for your body weight, and posts your coach note.

**Lost or leaked key?** Settings → **Connect your AI** → **Revoke** (stops it now) or **Create a new
key**, then update each client. The operator can do the same with `pnpm admin ai-key revoke|issue <user>`.

## Streak widget (public link)

Your streak on your phone's home screen, without signing in. The link shows **only** your streak in
workout days and your latest workout date; nothing else from your account.

1. Ask your AI agent: "turn on my SquadFit streak link". It calls `share_streak` and replies with
   `<ApiUrl>/public/streak/sfs_...`. Copy it now: SquadFit keeps only a hash, so it can't show it again.
2. Check it:

   ```sh
   curl -s <ApiUrl>/public/streak/sfs_...
   # {"streak":9,"lastWorkoutDate":"2026-12-23"}
   ```

3. Point any widget that reads a URL at it. For example, in Scriptable (iOS):

   ```js
   const s = await new Request("<ApiUrl>/public/streak/sfs_...").loadJSON();
   const w = new ListWidget();
   w.addText(`${s.streak}`).font = Font.boldSystemFont(44);
   w.addText("day streak");
   Script.setWidget(w);
   ```

- **New link:** ask again (`share_streak`); the old link stops working.
- **Turn it off:** "turn off my streak link" (`stop_streak_share`). Anything holding the old link gets 404
  within 5 minutes (answers are cached for 5 minutes).
- **Status:** `get_streak_share` says whether it's on and when a widget last read it.
- Unknown, malformed or turned-off links all get the same 404. API Gateway throttles the route
  (5 requests a second, bursts of 10, for everyone together).

## Spec-driven development

Built with [Spec Kit](https://github.com/github/spec-kit). In Claude Code:

```
/speckit-specify  Workout tracker: checklist of workouts with duration and calories burned (PRD §3.1)
/speckit-clarify
/speckit-plan
/speckit-tasks
/speckit-analyze
/speckit-implement
```

Suggested feature order: **001 user accounts → 002 workout tracker → 003 nutrition tracker →
004 global leaderboard → 005 streaks & nudges.**

## Deploying the web app (Amplify Hosting)

The Next.js app runs on AWS Amplify Hosting (SSR, `WEB_COMPUTE`), built by [amplify.yml](amplify.yml).

1. Amplify console → **Create new app → GitHub** → authorize → pick `TacticalHacker/calci`, branch `main`. Tick "My app is a monorepo" and enter `apps/web`.
2. Region `ap-south-1`. Under **Environment variables** add `API_URL`, `COGNITO_REGION=ap-south-1`, `COGNITO_CLIENT_ID` (values from the Api and Auth stack outputs, see the table above) and `AMPLIFY_MONOREPO_APP_ROOT=apps/web`.
3. Deploy; sign in at the `*.amplifyapp.com` URL.

## API custom domain

The API and `/mcp` are served at `squadfit-api.roshansidequest.com` (`apiDomain` in `infra/lib/config.ts`). DNS is in
Cloudflare. The `execute-api` address stays on, so older clients keep working. One-time setup:

1. Run `pnpm deploy:dev` from a terminal, not GitHub Actions. It pauses while AWS waits for proof of the domain.
2. AWS console → **Certificate Manager** (`ap-south-1`) → the pending certificate → copy its CNAME into Cloudflare, set to
   **DNS only**. The deploy continues within a few minutes. Keep the record: AWS renews the certificate with it.
3. In Cloudflare add a CNAME `squadfit-api` → the `ApiDomainTarget` output, **DNS only**. The orange cloud's bot
   protection could block AI clients and the iPhone Shortcut.
4. Check it: `curl -i https://squadfit-api.roshansidequest.com/public/pulse` answers 200.
5. In Amplify set `API_URL=https://squadfit-api.roshansidequest.com` and redeploy. Settings and the Muse prompt follow it.

## Deploy from GitHub Actions

Actions tab → **Deploy - SquadFit** → **Run workflow** on `main` ([deploy.yml](.github/workflows/deploy.yml)). It runs
`pnpm check`, deploys the three CDK stacks, then starts an Amplify build of `main`. It does not wait for that build:
check the Amplify console. If the backend fails, the frontend is not started. Migrations and backfills
(`pnpm admin ...`) are not included.

It uses the same AWS role as Winscope, `winscope-deploy-agent` (same account). One-time setup, with admin credentials (save the block as a script and run it with `bash -e`, so it stops at the first error):

```sh
export AWS_REGION=ap-south-1
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
: "${ACCOUNT:?not signed in to AWS; set AWS_PROFILE and start again}"
gh secret set AWS_ACCOUNT_ID --repo TacticalHacker/SquadFit --body "$ACCOUNT"

# Let this repo's main branch use the role; Winscope's own access stays as it is. Safe to re-run.
# The numeric ids are part of this repo's OIDC subject; the plain owner/repo form is refused.
TRUST=$(aws iam get-role --role-name winscope-deploy-agent --query Role.AssumeRolePolicyDocument --output json |
  jq --arg account "$ACCOUNT" '.Statement |= (map(select(.Sid != "SquadFit")) + [{
    Sid: "SquadFit",
    Effect: "Allow",
    Principal: { Federated: "arn:aws:iam::\($account):oidc-provider/token.actions.githubusercontent.com" },
    Action: "sts:AssumeRoleWithWebIdentity",
    Condition: { StringEquals: {
      "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
      "token.actions.githubusercontent.com:sub": "repo:TacticalHacker@35533398/SquadFit@1454043234:ref:refs/heads/main"
    } }
  }])') &&
aws iam update-assume-role-policy --role-name winscope-deploy-agent --policy-document "$TRUST"

# The role can already deploy CDK; this adds SquadFit's Amplify build.
aws iam put-role-policy --role-name winscope-deploy-agent --policy-name squadfit-amplify --policy-document '{
  "Version": "2012-10-17",
  "Statement": [{ "Effect": "Allow", "Action": "amplify:StartJob",
    "Resource": [
      "arn:aws:amplify:ap-south-1:'"$ACCOUNT"':apps/ddkuowslnz8t7/branches/main",
      "arn:aws:amplify:ap-south-1:'"$ACCOUNT"':apps/ddkuowslnz8t7/branches/main/jobs/*"
    ] }]
}'

# Stop Amplify building on every push to main, so the frontend only ships after the backend.
aws amplify update-branch --app-id ddkuowslnz8t7 --branch-name main --no-enable-auto-build
```
