# Handoff

Newest entry first. Each agent adds an entry at the end of a session (use the `handoff` skill).

## 2026-12-29: claude, one medicine, many groups on `claude/zen-ramanujan-ho6khc`
**Done:** #71-#74: access by owner with "can edit" and a per-group sharing switch (one new migration),
leaving no longer deletes, the app loads by person, new Settings, group, person and after-joining
screens. pgTAP, Jest, type-check, lint and the Android bundle pass. The migration was run on data
made under the old schema (access and rows identical), and the 1.2.0, 1.4.0 and 1.5.0 data calls
against it.
**Watch out:** not run on a phone or emulator; screens looked at only in a desktop browser. Old apps
were checked by their data code, not their APKs. Nothing is deployed. Apply the migration before the
app update, never after. Differences from the approved plan are listed in docs/PLAN.md.
**Next:** #75 review (migration first), then #76 (docs/SETUP.md, "Releasing one medicine, many groups").

## 2026-12-28: claude, Daylight second pass on `claude/zen-ramanujan-ho6khc`
**Done:** #66-#69: one bar (Me, My medicines, Family), motion without bounce, Taken shown before the server answers, dimmed scenery, another person's day as a card. TypeScript only, version still 1.5.0. Jest, type-check, lint and the Android bundle pass.
**Watch out:** not run on a phone or emulator; looked at only in a desktop browser (no icons or fonts there). Check speed and feel, drag to close the card, Android Back inside it, TalkBack with the card open, largest font and Hindi in the bar. Pushed pages and confirmation sheets still use Android's own animations.
**Next:** review and merge the PR, then #70 (an over-the-air update; no new APK).

## 2026-12-27: claude, Daylight redesign (1.5.0) on `claude/zen-ramanujan-ho6khc`
**Done:** #58-#64: Me and Family, the sky, sun path, My medicines panel, day sheet, history page, time tiles, motion. No server change. Jest, type-check, lint, pgTAP, Android bundle and an arm64 debug build pass.
**Watch out:** never run on a phone or emulator. Screens were looked at only in a desktop browser, where the fonts, icons, gestures and Android behaviour differ. Check smoothness, swipe and drag, the flying pill, TalkBack order (also behind the panels), largest font, Hindi wording and the widget. Needs a new APK; do not publish it as an update to 1.4.0 phones. `expo-doctor` reports nine newer Expo patch versions; not upgraded here.
**Next:** review and merge the PR, then #65.

## 2026-12-27: claude, review fixes on `claude/product-features`
**Done:** nine review findings fixed with tests: a late "Take now" no longer reuses a lost record's id; the second-dose warning holds past midnight; expiry alarms due but not delivered are kept; alerts wait for notification permission; Today reloads as-needed medicines and says when it cannot; low-stock marks on the member chips; days left, course-end and widget wording.
**Watch out:** still nothing seen on a device. Someone with no scheduled dose of their own is never shown the reminder setup prompt, so may not be asked for notification permission.
**Next:** as below.

## 2026-12-26: claude, four product features (1.4.0) on `claude/product-features`
**Done:** #50-#57: every-N-days, monthly and as-needed medicines; low-stock and expiry alerts on the phone; English and Hindi with large-text layouts; Android next-dose widget. pgTAP, Jest, type-check and lint pass, and a debug APK builds. Approach and review in docs/PLAN.md.
**Watch out:** nothing has been seen on a phone or emulator: check the widget, Hindi rendering, the largest font size and the alerts. The Hindi wording needs a Hindi reader. Nothing deployed; `medapp-prod` untouched.
**Next:** review and merge the PR, then "Releasing 1.4.0" in docs/SETUP.md (migrations, `send-push`, APK).

## 2026-12-27: claude, merged `origin/main` into `claude/medicine-photo-stock`
**Done:** brought in the notification wording from PR #1; the nudge screen now has one preview with the new text.
**Watch out:** not pushed. APK 1.2.0 was built before this merge, so its nudge preview shows the old wording (the notifications themselves are new, from the live `send-push`).
**Next:** push and merge into `main`; ship the preview change as an update for 1.2.0.

## 2026-12-27: claude, stock and photo work committed
**Done:** committed the 1.2.0 work on `claude/medicine-photo-stock`. The user reports that quantity now reduces correctly on the live app.
**Watch out:** `origin/main` has the newer notification wording (PR #1) that this branch and the 1.2.0 APK do not include; merging it conflicts in `nudge-screen.test.tsx`. Not pushed.
**Next:** merge `origin/main` into this branch and fix that conflict, then push.

## 2026-12-16: claude, `medapp-prod` updated and APK 1.2.0 built (branch still NOT committed or pushed)
**Done (with the user's OK):** pushed migration 20261215000001 to `medapp-prod`; set `PHOTO_FUNCTION_SECRET`; deployed `medicine-photo`; added the Vault secrets `photo_function_url` and `photo_function_secret`. Started EAS production build 1.2.0 (build 5, `18d76926`), which finished: https://expo.dev/artifacts/eas/TptYZy4PNPKuRLN3MbR0QkTqI8d6bHhpZiZ2Bucx_vE.apk (expires about 2026-12-30). Not yet downloaded or installed to check it.
**Checked on the live project:** new columns; private JPEG-only bucket with no storage policies; no function open to `anon`; server-only functions closed to users; the function refuses signed-out calls; the scheduled cleanup reached the function and got 200. Not checked there: uploading a photo (needs a signed-in phone).
**Watch out:** the live server and this APK come from uncommitted files on `claude/medicine-photo-stock`; commit them. Do not publish updates from this branch to 1.1.0 phones.
**Next:** install 1.2.0 over the old app on each phone (do not uninstall), add a medicine photo on a real phone, commit and merge, then #29 and #18.

## 2026-12-16: claude, photos moved to Supabase Storage (same branch, NOT committed, pushed or deployed)
**Done:** at the user's request (no card), photos now live in a private Supabase bucket `medicine-photos` instead of R2. The bucket is created by the migration and has no policies, so only the `medicine-photo` function (service role) can touch it. The function returns link paths and the app puts its project address in front. `aws4fetch` and every `R2_*` secret are gone. A missing file no longer breaks the other thumbnails. This replaces the R2 parts of the entry below.
**Reviewed:** Codex, storage change only: 4 findings, all fixed. An upload with an unclear result could delete a photo in use; a member could reattach an old file name (now only the function names files); unrecorded uploads could stay forever (now noted first, swept after an hour); a database test failed where Vault secrets already exist. This also replaces the "rejected" note about `set_medicine_photo` below.
**Checked:** 524 app tests, 510 database tests, lint, types, the end-to-end script against local Storage (including that a member cannot read or write the bucket directly), and one photo saved and shown on the emulator. Not checked: the cloud project.
**Next (#36, ask before each live change):** push migration `20261215000001` (`--remote`), set `PHOTO_FUNCTION_SECRET`, deploy the function, add the two Vault secrets, build APK 1.2.0 (docs/SETUP.md, "Medicine photos"). The user has nothing to set up first.

## 2026-12-15: claude, photo, expiry, stock and new Settings (branch `claude/medicine-photo-stock`, NOT committed, pushed or deployed)
**Done (unattended session):** #30 to #34. A medicine can have a photo of the pack, an expiry date and a quantity left. Each dose recorded as taken takes its amount out of the quantity on the server (so every phone agrees); undo or skip-after-taken puts back exactly what was taken; missed and skipped doses take nothing; it stops at 0. The amount is the leading number of the dose text ("2 tablets" 2, "1/2" 0.5, "2.5 ml" 2.5, no number 1, and "500 mg"/mcg/g/IU/% count as 1). Stock lines and photos show on the Medicines tab (both its dose rows and its list), not on the Today tab, ("12 left, about 6 days" when a week or less is left, "Expires in 20 days", "Expired ..."). Photos are shrunk on the phone (1024 px JPEG, under 1 MB), stored in a **private Cloudflare R2 bucket** through the Edge Function `medicine-photo` (members only, links last 1 hour, old files deleted by pg_cron every 10 minutes); chosen over Cloudinary because its private links can expire on the free plan (reasons in docs/PLAN.md). Settings is one compact list (profile row, Reminders, Family, Account, version) with the same confirmation sheets.
**Reviewed:** Codex reviewed the working tree (16 findings); 14 were real and are fixed, 2 rejected. Fixed: the scheduled purge did not send `x-action: purge` (the cron call would have got a 400; now tested at the database); "60000 IU" was read as 6000 (both parsers); an expiry-only edit put back a stale quantity (`set_medicine_stock` now has per-field flags); a failed stock save lost the reminder resync and made Save add a duplicate (now a partial-save note); a new count voids old refunds; failed purges are retried with backoff and never dropped; photo upload recovers when recording the key fails; request bodies are capped while read; JPEGs must end with FF D9; stock refreshes when doses change; photo links renew and retry; Save waits for photo preparation; a failed photo removal says the photo may still be visible; days-left no longer double counts overlapping schedules or loses a day to floating point; stock is announced on Today rows; large-text layout of the photo buttons and Settings values. Rejected: `set_medicine_photo` attaching a chosen key (the key must sit under the medicine's own id and carry 128 random bits, so it cannot be guessed or reached from another group); checking JPEG dimensions (the phone makes the file, only a cut-short upload was a real risk).
**Checked:** 521 app tests, 500 database tests, lint, types, `expo-doctor`, Android bundle, and the end-to-end photo script against a local S3 server. On the emulator (light and dark): Settings; stock lines; a dose taken took 5 to 4; camera permission denied message; choosing a gallery photo, saving it and seeing it in the list, against a local S3 server and the local function; the purge deleted the file. Not checked: the camera itself, a real phone, large text, TalkBack, Cloudflare R2 itself (only a local S3 server), the cloud database.
**Your steps (#36, docs/SETUP.md "Medicine photos"):** make the R2 bucket and API token; `supabase secrets set` and deploy `medicine-photo`; two Vault secrets; push the migration `20261215000001` to `medapp-prod` (it adds columns, replaces `set_dose_status`; check `--remote`); build APK 1.2.0. Push the migration before installing 1.2.0. Do NOT publish an update from this branch to 1.1.0 phones (new native modules; runtime version is 1.2.0).
**Watch out:** the uncommitted `.gitignore`, HANDOFF and TASKS edits from before are carried in this branch. Stock can only be cleared by editing the form (empty field). A dose text like "10 units" deducts 10. Photos are not in any push or WhatsApp message. The local test S3 container, `functions serve`, Metro and emulator were stopped at the end.
**Next:** look it over, commit it, then #36, then #29 and #18.

## 2026-12-14: claude, APK 1.1.0 built
**Done:** EAS production build 1.1.0 (versionCode 4, build `86041c45`), channel `production`, pointing at `medapp-prod`. Starts to the welcome screen on the emulator; sign-in not tried there. `.gitignore` now ignores `assets/Ref` in either case: the EAS upload refused the old lower-case rule.
**Unfinished (#29):** install over the current app on each phone without uninstalling, sign-in and data check on a real phone, then publish a test `eas update` and see it arrive.
**Next:** finish #29, then #18.

## 2026-12-13: claude, redesign merged and `medapp-prod` migrated
**Done:** `claude/ui-foundation` merged into local `main` (not pushed to GitHub). With the user's OK, pushed migration 20261213000006 to `medapp-prod`; checked there: the three columns exist, both save functions are SECURITY INVOKER, closed to `anon`, and take the old app's arguments.
**Watch out:** `supabase db push` and `db query` act on the local database unless given `--remote`.
**Next:** #29: build APK 1.1.0, install it over the app on each phone, publish a test update.

## 2026-12-13: claude, redesign reviewed (#28), fixes committed (not pushed or merged)
**Done:** Claude Opus reviewed `claude/ui-foundation` against `main` (Codex had hit its limit). Migration 20261213000006: nothing to fix; 1.0.0 phones keep working with it. Fixed: confirmation sheets hidden under 3-button navigation (checked on the emulator); TalkBack not saying a leading dose was missed, its food timing, or which dose a family member missed; sign-in errors not announced; dose stepper float digits; Back changing step while saving; nudge preview missing the WhatsApp text. All checks pass (390 app tests).
**Left as is:** saved shape, colour and food can be changed but not cleared (no screen offers it; an older app must not wipe them). #18 is still open.
**Next:** merge to `main`, push the migration to `medapp-prod` (ask first), then #29.

## 2026-12-13: claude, redesign built (branch `claude/ui-foundation`, committed, not pushed or merged)
**Done:** #19, #20, #22 to #27: every screen in the new look, with art and motion. #21: medicines have optional shape, colour and food (migration 20261213000006, applied locally only). App, database, lint, type and bundle checks passed; main screens looked at on the emulator, light and dark.
**Behaviour changes:** Today shows your own doses, plus others' missed ones; a person's full day is on their page (Family tab). Group management is under Family, "Manage group". Medicines shows one member at a time. Adding a medicine takes three steps.
**Not built from the design:** the halo after a dose lands in the ring; nudge as a bottom sheet with message choices (it is still a page); the "Mum took her dose" chip on Welcome. Android's date and time pickers keep their default colour. Large text and "Remove animations" were not tried on a device.
**Watch out:** push the migration to `medapp-prod` before installing 1.1.0, or medicines will not load (the 1.0.0 phones keep working either way). Do not publish updates from this code.
**Next:** #28 (includes reviewing the migration, needed before merge), then #29.

## 2026-12-13: claude, over-the-air update proven, #15 done
**Done:** published an EAS update (channel `production`, runtime 1.0.0) adding a line under the Settings title; the user saw it on their phone. Checked: the Email provider is off on `medapp-prod` (Google only).
**Watch out:** publish only from a copy with no local `.env`, so local values never reach phones; `npx eas-cli env:exec production "npx expo export --platform android"` lets you check the bundle first, then publish it with `--skip-bundler --input-dir dist`. The test line can go when Settings is redesigned.
**Next:** phase review; build the redesign (branch `claude/ui-redesign`), which needs a new APK.

## 2026-12-13: claude, UI redesign drawn (branch `claude/ui-redesign`, not committed past the wireframe)
**Done:** the user approved a new indigo and violet look with motion. All screens are designed:
- Look and motion reference: `docs/design/motion/premium.html`, `screens-2.html`, `premium.css` (videos beside them).
- Stages 1 and 2 (main screens, add medicine, person): Figma `MedApp Redesign`, stills `docs/design/figma-stage*.png`.
- Stages 3 and 4 (other screens, dark mode, states, build notes): Claude Design, https://claude.ai/artifact/BPu2mR8szvgogArp3m3rHX (private); copies in `docs/design/claude-design/`. The user has not reviewed these yet.
**Watch out:** Figma's free plan is out of connector calls. New in the design and needing migrations: medicine shape and colour, food choice. The app code is unchanged. Keep `assets/ref/` out of git.
**Next:** user reviews stages 3 and 4, then build the design into the app. Older items below (#15, Email provider, phase review) are still open.


## 2026-12-13: claude, first release APK built
**Done:** #15 setup merged (EAS `production` environment, expo-updates); APK 1.0.0 (versionCode 2) built. Download it from the project's Builds page on expo.dev. Google sign-in is on in `medapp-prod`.
**Unfinished:** install on a real phone and sign in (the client ID and release SHA-1 are only proven then); publish one `eas update` and see it arrive, then tick #15. Turn the Email provider off in `medapp-prod` if still on.
**Next:** finish #15, then the phase review.

## 2026-12-13: claude, `medapp-prod` backend ready
**Done:** `send-push` deployed, `PUSH_FUNCTION_SECRET` and both Vault secrets set (with the user's OK). Checked: 401 without the secret, 200 with it.
**Unfinished, #15:** waiting for the production Web client ID (Google console steps). Then EAS environment values, `google-services.json` as a file variable, and the APK build.
**Next:** finish #15, then the phase review.

## 2026-12-13: claude, #17 done, #15 started
**Done:** #17 merged (427 pgTAP, 361 Jest). All 13 migrations pushed to `medapp-prod`.
**Decided by the user:** reuse the `MedApp` Google Cloud project for production (docs/SETUP.md, "Environments and credentials"); console steps not done yet.
**Unfinished, #15:** on `medapp-prod`: deploy `send-push`, set `PUSH_FUNCTION_SECRET`, add the two Vault secrets. The Supabase CLI needs `--yes` for these in agent mode: **ask the user first**. Then EAS environment values, `google-services.json` as a file variable, and the APK build.
**Next:** finish #15, then the phase review.

## 2026-12-13: claude, paused by the user

**Unfinished, #17:** branch `claude/task-17` (worktree `../MedApp-claude-task-17`, WIP commit, local only, not merged). Tests passed before review (351 Jest, 427 pgTAP). Still to fix:
- If `delete_account` fails and `accountExists` cannot run, a later sign-out wipes unsent dose marks of an account that still exists. Wipe only when deletion is confirmed; keep data when unknown.
- After a timeout, do not clear the deletion marker on an immediate "account exists" (the delete may still commit).

Migration `20261213000005` is already applied to the local database but is not on `main`.

**Unfinished, #15:** `medapp-prod` exists and is linked from the main checkout; nothing pushed to it. After #17 is merged: `npx supabase db push --linked`, deploy `send-push`, set its secret and the Vault entries (docs/SETUP.md, "Cloud").
Google production sign-in is not set up. The user hit the Google Cloud project limit. Choose: reuse the `MedApp` project and delete its debug Android client (recommended; new emulator sign-ins then stop working), or reuse an unused project. The release SHA-1 is shown by `eas credentials` (production). Then EAS environment values, `google-services.json` as a file variable, and the APK build.

**Stopped:** emulator, Metro, local Supabase (data kept). Start again with `npm run db:start`, then `npm run android`.

**Next:** finish #17, then #15, then the phase review.

## 2026-12-13: claude, task #12 (nudges)
**Done:** push nudge (one per dose per 15 min), WhatsApp link, history. A real nudge reached the emulator. 416 pgTAP, 347 Jest.
**Watch out:** emulator delivery is sometimes delayed. Not seen on a device: the Nudge screen with a second member, and WhatsApp opening. Without WhatsApp installed, history still says it was opened. Cloud needs db push and a send-push redeploy.
**Next:** #15 (needs the cloud Supabase project), #17, then the phase review.

## 2026-12-13: claude, push verified
**Done:** FCM key uploaded by the user; missed-dose alert seen end to end on the emulator (test member removed afterwards).
**Watch out:** alert text is generic ("MedApp update"). Not yet tried on a real phone.
**Next:** #12 nudges.

## 2026-12-13: claude, task #11 (missed-dose alerts)
**Done:** missed job, send-push Edge Function, token registration, silent resync. Security review: low findings only (in #17). 394 pgTAP, 334 Jest.
**Watch out:** no push seen on a device yet. Group is alerted 45 min after due (missed at 30). Cloud needs db push, functions deploy, secret and Vault entries.
**Next:** verify push on the emulator, then #12 nudges.

## 2026-12-13: claude, tasks #13 and #14
**Done:** history and streaks, edit profile, reminders on/off, leave group, delete account. 358 pgTAP, 310 Jest.
**Watch out:** not tried on a device. History shows overdue pending doses as missed until #11. Delete account is permanent.
**Next:** #11 and #12 need the user's Firebase file and Expo login; #15 needs the Expo login.

## 2026-12-13: claude, task #10 (group Today screen)
**Done:** everyone's doses today, live via Realtime (member gets updates, outsider doesn't: checked against the local server). 340 pgTAP, 288 Jest.
**Watch out:** the publication sends inserts and updates only. A reminder tap for another group's dose opens the active group. Not yet tried with two devices.
**Next:** #13 history and #14 settings; #11 waits for the user's Firebase and Expo accounts.

## 2026-12-13: claude, first try-out passed
**Done:** real Google sign-in and reminders confirmed by the user on the emulator; #4 ticked.
**Watch out:** the local database now holds the user's own test data: don't run `db:reset` or `db:stop` without asking; apply migrations with `npx supabase migration up`.
**Next:** #10 Today screen for the whole group.

## 2026-12-12: claude, phase 4 fixes and checkpoint
**Done:** review and emulator findings fixed. 337 pgTAP, 275 Jest. Main flow walked through on the emulator with a test user.
**Watch out:** apply migrations to cloud before shipping the app. After app.json changes run `npx expo prebuild --platform android`.
**Next:** user tries the app (needs Google values, docs/SETUP.md). Then #10 Today screen for the whole group.

## 2026-12-12: claude, tasks #9 and #16 (marking doses)
**Done:** mark Taken/Skipped with undo and offline queue; today's own doses on Today; others' on member detail. 333 pgTAP, 264 Jest.
**Watch out:** offline marks record `acted_at` when sent, not tapped (matters for #11). New dose query not yet run against the real API.
**Next:** phase 4 review and emulator check, then the user tries the app; after that #10.

## 2026-12-12: claude, task #8 (reminders)
**Done:** local reminders with Taken/Snooze, offline queue, setup screen. 223 Jest. Verified on the emulator with the app killed and after reboot.
**Watch out:** not tried on a real phone (maker battery limits). Lock screen hides the medicine name only if the phone hides sensitive content. Max 100 scheduled reminders.
**Next:** #9 mark taken/skipped in the app.

## 2026-12-12: claude, task #7 (medicines)
**Done:** medicines tab, add/edit/stop with schedule picker, member detail. 321 pgTAP, 169 Jest.
**Watch out:** not tried on a device (date/time dialogs are mocked). Concurrent edits: last save wins. "Today's doses" on member detail waits for #9/#10.
**Next:** #8 reminders; phases 2 and 3 get one Codex review.

## 2026-12-12: claude, task #6 (dose generation)
**Done:** doses generated for today + 6 days per owner's time zone; triggers plus daily pg_cron (00:15 UTC). 292 pgTAP.
**Watch out:** #7 must edit a schedule with an update, not delete and add. #8 must reschedule reminders when pending doses are replaced (new ids).
**Next:** #7 medicines, then #8 reminders and #9 mark taken.

## 2026-12-12: claude, task #5 (groups)
**Done:** bottom tabs, create/join/invite/leave, admin remove member (also revokes unused invites). 251 pgTAP, 121 Jest.
**Watch out:** nothing tried on a device yet; new native modules need a fresh `npm run android`. `medapp://` links may not be tappable in WhatsApp, so the share text carries the code too. Member detail screen is still to do.
**Next:** #6 dose generation, then #7 medicines.

## 2026-12-12: claude, task #4 and phase 1 review
**Done:** Google sign-in, profile setup, route guard. Codex reviewed phase 1; all 5 findings fixed (226 pgTAP, 63 Jest).
**Watch out:** sign-in is untested live (Google values empty). Change dose status only through `set_dose_status(dose, status, revision)`. The Google sign-in library uses the legacy API per the builder; recheck when testing.
**Next:** #5 groups (incl. remove member), then #6 dose generation.

## 2026-12-12: claude, task #3 (database and security)
**Done:** 3 migrations, RLS on all tables, group/invite functions, 210 pgTAP tests. Security review by Opus; finding fixed.
**Watch out:** email sign-up is off locally (Google only); turn it off in the cloud projects too. Sign-out must delete the push token (#11). Former members' names need a fallback. 15-minute push-nudge limit is still to do (#12).
**Next:** #4 Google sign-in (needs the Google values in `.env` to test), then #5 groups incl. remove member.

## 2026-12-12: claude, wave 1 (tasks #1, #2)
**Done:** Expo app + local Supabase (#1, Sonnet); design and theme tokens (#2, Codex, reviewed). App opens on the `momentum_test` emulator.
**Watch out:** `npm run android` needs ANDROID_HOME and JAVA_HOME (Android Studio's jbr). Status bar icons are white on the light background. Phase 0 code has had no separate review.
**Missing env:** Google sign-in values (task #4), EAS project ID (#11), Supabase cloud values (deploy).
**Next:** #3 database and security rules, then #4 Google sign-in.

## 2026-12-12: setup
**Done:** Project created with agent-init.
**Next:** Task #1 in docs/TASKS.md.
