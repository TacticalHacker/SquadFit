# Quickstart: 041 class workouts

1. `pnpm check && pnpm synth`. No migration, backfill or new environment variable.
2. Deploy the API, then the web (old web ignores the new optional fields; old API simply omits them).
3. On Workouts → Activities:
   - Tap **Zumba** under "Add a class" → a Zumba row appears with 45 min and calories from your body weight.
   - Tap it to log (Moderate). Tap the logged row → choose **Hard** and **Lower** → calories go up; the line
     "N of 150 intensity minutes this week" updates.
   - Tap the mic → "power yoga for an hour, easy, core" → preview → **Save**. In Firefox, type the same sentence.
   - Say "yesterday crossfit 30 minutes hard" → saved on yesterday; "crossfit on" a day 3+ days back → goes on today
     with a note.
4. My workouts: set or clear **Class type** on any activity.
