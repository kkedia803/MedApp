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
- [x] #15 [claude] EAS Android build (APK) shared by link, and EAS Update for fixes.
  Done: a family member can install from the link and receive an update.

## 8. Redesign (docs/PLAN.md, "Redesign")
Each task keeps existing behaviour and tests passing. Version 1.1.0 is built only in #29; until then
do not publish updates from `main` (they would not match any installed phone).

- [x] #19 [claude] Foundation: new colours (light and dark), fonts, radii and gradients in `src/theme/`;
  add `react-native-svg` and `expo-linear-gradient`; version 1.1.0.
  Done: a test proves text contrast is at least 4.5:1 in both modes; all tests pass; Android bundle builds.
- [x] #20 [claude] after: #19. Shared parts: button, card, screen wash, serif title, tab bar with the Family
  name, fields, avatar, progress ring, bottom sheet, reduced-motion helper. Done: component tests.
- [x] #21 [claude] after: #19. Database: medicine `shape`, `colour`, `food` (all optional). Done: pgTAP;
  types regenerated; reviewed before merge. ‖ #20
  Built, tested and reviewed (20261213000006); pushed to `medapp-prod`.
- [x] #22 [claude] after: #20. Today: week strip, day ring, next-up card, missed row, "taken" animation.
  Done: screen tests, including recording and undo.
- [x] #23 [claude] after: #20. Family tab, person screen with week view, nudge sheet. Done: screen tests;
  no medicine names in messages.
- [x] #24 [claude] after: #20, #21. Medicines list, add medicine in 3 steps, edit and stop. Done: form tests.
- [x] #25 [any] after: #20. Settings, profile, reminder setup, create / invite / join / manage group.
  Done: screen tests. ‖ #24
- [x] #26 [any] after: #20. Welcome screen with art and new splash colour. Done: sign-in tests. ‖ #25
- [x] #27 [claude] after: #22-#26. Loading, empty, error and offline states; dark mode pass; reduced motion.
  Done: tests for each state.
- [x] #28 [claude] after: #27. Phase review (with #15-#18 open items).
  Reviewed by Claude Opus (Codex was out of limit); findings fixed. #18 stays open, not made worse.
- [ ] #29 [claude] after: #28. Build APK 1.1.0, install on a phone, publish a test update.
  Done: the user sees the new design and the update on their phone.

## 9. Photo, expiry, stock and settings (docs/PLAN.md, "Medicine photo, expiry and stock")
Branch `claude/medicine-photo-stock`. Version 1.2.0 (new native modules). Do not publish updates
from this branch to 1.1.0 phones. Nothing here touches `medapp-prod` until you say so.

- [x] #30 [claude] Database: `expiry_date`, `quantity`, `photo_key`; `doses.quantity_used`; deduction and
  restore in `set_dose_status`; `set_medicine_stock`, `set_medicine_photo`; photo purge queue.
  Done: pgTAP for deduction (1, 2, decimals, floor at 0, undo, skip, repeat), privileges, purge queue.
- [x] #31 [claude] after: #30. Edge Function `medicine-photo` on a private Supabase bucket (upload, view links, delete, purge).
  Done: Jest tests of the logic; end-to-end check against local Supabase Storage.
- [x] #32 [claude] after: #30. App: expiry date and quantity in the medicine form, shown on the
  the Medicines tab (not the Today tab) (stock is changed in the edit form; no separate sheet). Done: form and screen tests.
- [x] #33 [claude] after: #30, #31. App: take or choose a photo, shrink, upload, show, replace, remove.
  Done: tests; works on the emulator against the local S3 server.
- [x] #34 [any] Settings redone as a compact list. Done: screen tests; checked in light and dark.
- [x] #35 [claude] after: #30-#34. Phase review, all checks, emulator check, docs.
- [x] #36 [claude, after your OK] Deploy `medicine-photo`, set its secret, push the migration to `medapp-prod`,
  build APK 1.2.0 (steps in docs/SETUP.md).


## 10. Product features, app 1.4.0 (docs/PLAN.md, "Product features, app 1.4.0")
Branch `claude/product-features`. #37-49 and version 1.3.0 are taken by the postponed "make it safe" phase.
Nothing here is deployed, built by EAS or published.

- [x] #50 [claude] Database for schedule kinds: `repeat_kind`, `repeat_every`, `repeat_times`, generation,
  saving (1.2.0 safe), as-needed record and undo. Done: pgTAP, types regenerated.
- [x] #51 [claude] after: #50. App: form, schedule text, Take now, history and totals. Done: Jest.
- [x] #52 [claude] after: #51. Low-stock and expiry alerts on the phone. Done: Jest, no names in text.
- [x] #53 [claude] after: #51, #52. English and Hindi strings, language setting, localised dates.
- [x] #54 [claude] after: #53. Push language: `push_tokens.language`, `claim_pushes`, `send-push`.
- [x] #55 [claude] after: #53. Large-text layouts. **You:** check on a phone with the largest font.
- [x] #56 [claude] after: #51, #53. Android widget, names hidden by default. **You:** check on a phone.
- [ ] #57 [claude] after: #50-#56. Version 1.4.0, Android build, review, docs, PR.

## 11. Daylight redesign, app 1.5.0 (docs/PLAN.md, "Daylight redesign")
Branch `claude/zen-ramanujan-ho6khc`. No server or migration change. Nothing is built by EAS or published.

- [x] #58 [claude] Sky tokens and scenery; Reanimated; version 1.5.0. Done: contrast test per sky.
- [x] #59 [claude] after: #58. Two places (Me, Family); Medicines and Settings leave the tabs. Done: routing tests.
- [x] #60 [claude] after: #59. Me and another person's screen, sun path, day sheet, history page. Done: Jest.
- [x] #61 [claude] after: #59. My medicines panel with stock bars. Done: Jest.
- [x] #62 [claude] after: #59. Family: who needs help. Done: Jest.
- [x] #63 [claude] after: #58. Forms, settings, sign-in, nudge and widget in the new look; time tiles. Done: Jest.
- [x] #64 [claude] after: #60-#62. Motion, reduce motion, large text, Hindi strings. Done: Jest; arm64 debug build.
- [ ] #65 [you] after: #64. Build APK 1.5.0 and check it on phones (docs/SETUP.md, "Releasing 1.5.0").
  Done: smooth on a cheap phone, TalkBack, largest font and Hindi read well.

## 12. Daylight, second pass (docs/PLAN.md, "Daylight, second pass")
Branch `claude/zen-ramanujan-ho6khc`. TypeScript only; app version stays 1.5.0.

- [x] #66 [claude] One bar: Me, My medicines, Family. Done: routing and screen tests.
- [x] #67 [claude] Quick motion with no bounce; Taken shows at once and comes back if it fails. Done: Jest.
- [x] #68 [claude] Dimmed scenery. Done: contrast and veil tests.
- [x] #69 [claude] after: #66. Another person's day as a card. Done: Jest.
- [ ] #70 [you] after: #66-#69. Publish the update and check it on phones (docs/SETUP.md, "The second
  Daylight pass, as an update"). Done: nothing bounces, and nobody mistakes another's card for their own day.

## 13. One medicine, many groups (docs/PLAN.md, "One medicine, many groups")
Branch `claude/zen-ramanujan-ho6khc`. One new migration; no new native code, app version stays 1.5.0.
Nothing is deployed, built by EAS or published.

- [x] #71 [claude] Database: owner-based access, "can edit", the sharing switch, home group, keys that
  keep medicines on leaving, push by who can see. Done: pgTAP for every permission path and refusal.
- [x] #72 [claude] after: #71. Check the migration on data made under the old schema, and the 1.2.0,
  1.4.0 and 1.5.0 data calls against it. Done: access and rows identical; lifecycle run.
- [x] #73 [claude] after: #71. App: load by person, view-only screens, refusals, duplicates,
  no-group state. Done: Jest.
- [x] #74 [claude] after: #73. Settings, groups, one group, one person, after-joining screens, English
  and Hindi. Done: Jest; looked at in a desktop browser.
- [ ] #75 [codex] after: #74. Review before merge, the migration first (security rules).
- [ ] #76 [you] after: #75. Release in order: dump, migration, app update, APK for older phones
  (docs/SETUP.md, "Releasing one medicine, many groups").
  Done: two phones, one old and one new, checked side by side.
