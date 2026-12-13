# Tasks

Owner tags: `[claude]` design-heavy / many files (Claude Code, Sonnet), `[codex]` well-specified /
self-contained (Codex, GPT-6.2 Sol), `[codex-ui]` UI/UX design (`codex -p ui`), `[any]` either.
Each task says what "done" means. `after:` = must wait for. `‖` = can run in parallel (own worktree).
One branch per task; merge when tests pass. One review per phase (the numbered headings), by Codex;
security rules and auth are reviewed before merge. Claude builds by default to spare Codex's limit. **You** = a step only you can do (accounts, keys).

## 0. Setup
- [x] #1 [claude] Scaffold the Expo app (TypeScript, Expo Router, Android only) and Supabase locally
  (`supabase init`, `supabase start`); fill every TODO in AGENTS.md (use `project-setup`).
  Done: app opens in the Android emulator, `supabase start` works, a sample test passes, AGENTS.md commands verified.
- [x] #2 [codex-ui] ‖ #1 UI/UX: screen map and wireframes for Sign in, Groups, Today, Member, Medicine form,
  Nudge; colours, type scale, spacing as theme tokens. Large text and high contrast (older family members).
  Done: `docs/DESIGN.md` plus a theme tokens file.

## 1. Data and security
- [x] #3 [claude] after: #1. Database migrations for all tables in PLAN.md, with RLS on every table.
  Done: migrations apply on a fresh local DB; pgTAP tests prove members can read their group and outsiders can't.
- [x] #4 [claude] after: #1 ‖ #3. Google sign-in through Supabase Auth on Android; create the profile
  (name, timezone, optional phone) on first sign-in; sign out. **You:** create the Google Cloud OAuth client.
  Done: sign-in works on the emulator; profile row exists; tests for the profile form.
  Verified with real Google sign-in on the emulator, 2026-12-13.

## 2. Groups
- [x] #5 [claude] after: #3, #4. Create group, invite by code/link, join, member list, leave group (warn that it deletes your medicines there),
  and an admin-only "remove member" (database function + test).
  Done: two test users can end up in the same group; tests for join with expired/used codes.

## 3. Medicines
- [x] #6 [claude] after: #3 ‖ #5. Dose generation: Postgres function that creates 7 days of `doses`
  from schedules in each member's timezone; runs on change and daily (pg_cron).
  Done: pgTAP tests for daily, weekday-only and timezone cases.
- [x] #7 [claude] after: #2, #5, #6. Add / edit / stop a medicine for yourself or another member,
  with a schedule picker. Done: dose rows appear for the right person; form tests.

## 4. Reminders
- [x] #8 [claude] after: #7. Local reminders: schedule upcoming doses on the device with Taken / Snooze
  actions; reschedule when doses change; ask for exact alarms and battery-optimisation exclusion.
  Done: a reminder fires on the emulator and Taken marks the dose.
- [x] #9 [claude] after: #8. Mark taken / skipped from the app; undo within a few minutes.
  Done: status updates in the DB; tests.

## 5. Family view
- [x] #10 [claude] after: #9. Today screen: each member's doses with taken / pending / missed, live via Realtime.
  Done: marking a dose on one emulator updates the other within seconds.

## 6. Missed doses and nudges
- [x] #11 [claude] after: #10. pg_cron job marks missed doses; Edge Function sends push through Expo;
  store push tokens. **You:** create the Firebase project and give its FCM key to EAS.
  Also: the missed-dose job must skip doses whose medicine is stopped or whose schedule was removed.
  And handle offline "Taken" taps arriving late: do not alert the group too eagerly.
  And send the owner a silent push when someone else records their dose or changes their medicine,
  so their phone resyncs and does not remind them to take it twice.
  Done: a missed dose triggers a push alert on a real Android phone.
  Verified 2026-12-13 on the emulator: a missed dose alerted the other member's device.
- [x] #12 [claude] after: #11. Nudge button: push nudge (rate-limited) and WhatsApp `wa.me` link; nudge history.
  Done: nudge arrives as a push; WhatsApp opens with the message filled in; rate-limit test.

## 7. Polish and install
- [x] #16 [claude] after: #9. Moving a dose time from later today to an already-past time leaves no dose
  today; keep today's pending dose instead. Done: pgTAP case.
- [x] #13 [claude] History and streaks per member.
- [x] #14 [claude] Settings: edit profile, notification preferences, leave group, delete account (with data).
- [x] #17 [claude] Small review notes: forget local data if the phone signs out after a failed or lost "delete account"
  reply; Today reloads twice on each live reconnect.
  Push: cap tokens per user and check their format; throttle resync pushes; turn on Expo enhanced push security.
  Done: tests.
- [ ] #18 [any] `send_nudge` allows one push per dose, so several open doses allow several; consider a
  per-person limit. Done: pgTAP case.
- [ ] #15 [claude] EAS Android build (APK) shared by link, and EAS Update for fixes.
  Done: a family member can install from the link and receive an update.
