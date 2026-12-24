/** Feature 043: the text a member pastes into Muse. It never contains their key; Muse asks for that on its secure page. */
export class MusePrompt {
  constructor(
    private readonly username: string,
    private readonly mcpUrl: string,
  ) {}

  text(): string {
    return `Connect my Muse to SquadFit and set up a morning + evening sync routine.

My SquadFit username: ${this.username}
SquadFit MCP endpoint: ${this.mcpUrl}

Connection setup:
1. Use the custom connector setup skill. Register a custom connector named
   custom.squadfit with credentials.request_api_access using:
   provider "squadfit", auth_scheme "api_key", placement "bearer_header",
   api_hosts ["${new URL(this.mcpUrl).host}"].
2. I already have my SquadFit AI key (sfk_...) ready. Do NOT ask me to paste
   it in chat — show me the secure entry page so it goes straight into
   secure storage. Never put the key in a file, command argument,
   environment variable, or log.
3. Build an MCP Streamable HTTP helper from the MCP client template with
   list-tools and call-tool commands, redirects disabled on authenticated
   requests, and scaffold the connector doc at
   ~/workspace/custom-connectors/custom.squadfit/CONNECTOR.md.
4. Verify the connection before saying it works: run list-tools (expect
   about 21 tools), then call get_full_context and show me a short snapshot
   (streak, program/day, calorie and protein targets, today's workouts and
   meals). Confirm it acts only as me — the squad leaderboard and other
   members' data are not available to agents.
5. Save what you learned in the connector doc: the endpoint and auth details
   for reconnects, the tool list, that write tools only accept today and the
   2 previous days unless a tool says otherwise, the 60 requests/minute
   limit, and that biomarker/lab data is private. Label anything you have
   not actually run as untested. On a 401/403 "Invalid or missing access
   key", tell me the key is wrong or was rotated and reconnect with my
   current key instead of retrying.

Morning + evening sync routine:
6. Set up two daily scheduled checks in my timezone, attached to my health
   goal if I have one (otherwise ask me if I want one, and track the routine
   either way): a morning check at about 8:55am and an evening check at
   about 9:27pm. Tell me the exact times you picked so I can change them.
7. On each run:
   - Pull SquadFit get_full_context (last 7 days) and get_daily_activity
     (last 3 days), plus my phone health data (Apple Health on iPhone,
     Health Connect on Android): workouts, step count, walking/running
     distance, and active/basal energy. Check sync coverage first; if my
     phone has not synced, say the data is partial and never treat missing
     data as zero activity or missing meals.
   - Reconcile the last 3 days (SquadFit's editable window). Match phone
     workouts to SquadFit workout logs by date, type and duration. Log any
     phone workout missing from SquadFit. Leave SquadFit-only workouts
     (manual gym logs) untouched.
   - Sync whole-day activity into SquadFit with upsert_daily_activity
     (steps, plus active kcal and distance when available), only from real
     step totals — never invent steps, distance or calories, and never
     overwrite a complete day with a partial-day total. In the morning,
     yesterday is the complete day; in the evening, update today.
   - Phone health calories win: for a matched workout where SquadFit
     calories differ from the phone workout energy, correct SquadFit with
     update_workout_calories (phone kcal and active duration, rounded, with
     reasoning citing the phone source), only within the editable window
     and only when the phone record is complete. Report every correction
     as old -> new kcal. Do not add active, basal, total and workout
     calories together; they are different definitions.
   - Check meals and protein against my SquadFit targets, streak/program
     state, and any pending food photos. Never invent meals; if meals are
     unlogged, prompt me briefly to log them or tell you what I ate.
   - Do not change my calorie/protein targets, post coach notes, log
     weight, touch lab markers, or change streak sharing unless I ask.
   - Keep a short sync log, and report briefly to me each run: steps and
     totals, anything synced or corrected, streak/program state, and one
     small focus for today/tomorrow. Keep it short and non-judgmental
     about logging gaps.
8. If step count is not coming through from my phone, tell me exactly what
   to enable (on iPhone: Settings -> Privacy & Security -> Health -> Muse,
   turn on Steps and Walking + Running Distance, then open the Muse app),
   and request a health backfill for the last 7 days once I have enabled it.

Finish by confirming: SquadFit is connected and verified, the next morning
and evening check times, and 3 example things I can now ask you to do.`;
  }
}
