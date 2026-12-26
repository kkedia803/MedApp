# MedApp plan

## Goal
A medicine tracker for families and small groups. Everyone in a group installs the
app, adds their medicines (or adds them for another member), gets reminders, and can
see whether the others took theirs today. If someone hasn't, any member can nudge
them by push notification or WhatsApp.

## Scope
**MVP (in order):** Google sign-in → groups and invites → medicines and schedules
(for self or another member) → on-device reminders with Taken / Snooze → today's
status for the whole group, live → missed-dose detection → nudges (push + WhatsApp link).
Then: history and streaks, settings, account deletion.

**Not now:** iPhone, Play Store / App Store release, SMS or email login, automated
WhatsApp messages (Business API), members without the app
("managed" members), widgets.

## Platform and stack
| Part | Choice |
|---|---|
| App | React Native + Expo (TypeScript), Expo Router. **Android only for now** |
| Install | APK from EAS Build, shared by link; JS fixes via EAS Update |
| Backend | Supabase: Postgres, Auth (Google), Row Level Security, Realtime, Edge Functions, pg_cron |
| Environments | Supabase local (`supabase start`, needs Docker) → `medapp-dev` → `medapp-prod` (free plan, 2 projects) |
| Reminders | `expo-notifications` local scheduled notifications (no server needed) |
| Push (nudges, alerts) | Expo push service → Firebase Cloud Messaging (Firebase used for push only) |
| WhatsApp | `https://wa.me/<phone>?text=<message>` link; the user taps Send |
| Tests | Jest + React Native Testing Library; pgTAP tests for database rules |
| Budget | $0 |

## Data model (first cut)
- `profiles`: id (= auth user), display_name, phone (optional, for WhatsApp), timezone, created_at
- `groups`: id, name, created_by, created_at
- `group_members`: group_id, user_id, role (`admin` | `member`), joined_at
- `group_invites`: code, group_id, created_by, expires_at, max_uses, uses
- `medicines`: id, group_id, for_user_id, added_by, name, dose_text, notes, start_date, end_date, active
- `schedules`: id, medicine_id, time_of_day, days_of_week (empty = every day)
- `doses`: id, medicine_id, schedule_id, local_date, for_user_id, scheduled_at (UTC), status (`pending` | `taken` | `skipped` | `missed`), acted_at, acted_by, revision
- `nudges`: id, dose_id, from_user_id, to_user_id, channel (`push` | `whatsapp`), created_at
- `push_tokens`: user_id, token, platform, updated_at

## Key flows
- **Dose rows:** a Postgres function creates `doses` for the next 7 days from each
  schedule, in the member's timezone; it reruns when a medicine or schedule changes
  and daily via pg_cron.
- **Reminders:** each phone schedules local notifications for its owner's upcoming
  doses, with Taken / Snooze actions. Taken updates the dose row.
- **Recording:** the app calls `set_dose_status` with the dose's `revision` it was
  showing; if someone recorded or undid it since, the call fails and the app reloads.
- **Missed:** pg_cron runs every 5 minutes; a dose still `pending` 30 minutes after
  `scheduled_at` becomes `missed` (not if its medicine is stopped or its time removed).
  15 minutes later, if still missed, the rest of the group gets one push alert.
- **Push:** the database queues pushes and calls the `send-push` Edge Function, which only
  accepts the database's secret. A silent push tells a phone to resync its reminders when
  someone else records its owner's dose or changes their medicines.
- **Today screen:** every member's doses for today with status, kept live with Realtime.
- **Nudge:** button on a pending or missed dose. Push goes through an Edge Function
  (rate-limited: one nudge per dose per 15 minutes); WhatsApp opens a prefilled message.

## Security (health data)
- RLS on every table from the first migration. Rule of thumb: you can read or change
  a row only if you are a member of its group.
- pgTAP tests prove a user from another group sees nothing.
- The `service_role` key lives only in Edge Function secrets, never in the app or git.
- Store the minimum: medicine name, dose text, times. No diagnoses.
- Run Supabase's Security Advisor before each prod deploy.

## Android gotchas
- Ask for exact-alarm permission and to exclude MedApp from battery optimisation,
  or reminders arrive late on Xiaomi, Oppo, Vivo, Samsung and similar phones.
- Google sign-in needs the app's signing SHA-1 registered in Google Cloud (dev and release keys).

## Decisions
<!-- date: decision (why). Defaults marked (default) can be changed by the user. -->
- 2026-12-12: Android only, no store release (focus; $0 budget).
- 2026-12-12: Expo + Supabase (built-in auth, RLS, realtime and cron; nothing to host).
- 2026-12-12: Google sign-in only (free; no SMS/email cost).
- 2026-12-12: WhatsApp via `wa.me` link, not the Business API (free, no Meta approval).
- 2026-12-12: (default) Any group member can add or edit medicines for any member; each medicine shows who added it.
- 2026-12-12: (default) All medicines are visible to the whole group; a "private" flag can come later.
- 2026-12-12: (default) Missed after 30 minutes; nudges limited to one per dose per 15 minutes.
- 2026-12-13: (default) Missed alert at 45 minutes, so a Taken tapped offline can arrive first; none for doses over 6 hours old.
- 2026-12-12: (default) Any member can mark another member's dose Taken / Skipped, shown as "Marked by {name}" (caregivers).
- 2026-12-12: (default) Push and WhatsApp messages never include medicine names; on-phone reminders do, hidden on the lock screen.
- 2026-12-12: (default) Snooze is 10 minutes, at most twice, never past the 30-minute missed cutoff.
- 2026-12-12: (default) Leaving a group deletes your medicines and doses there; admins can remove members.
- 2026-12-12: (default) Invites: 1 use, 7 days by default; any member can create one.
- 2026-12-12: (default) A dose can be marked from 1 hour before it is due; its owner can always correct someone else's record.
- 2026-12-12: (default) At most one dose per schedule per day; a time changed after it has passed applies from tomorrow.

## Redesign (approved 2026-12-13)
**Goal:** move the app to the approved look and motion: indigo and violet, serif headings, gradients,
3D pill art. Phased so the app stays usable after every task.

**References:** `docs/design/motion/` (look and motion), `docs/design/claude-design/` and
`docs/design/claude-design-stage*.png` (other screens, dark mode, states), `docs/design/figma-brief.md`
(text sizes and targets).

**Approach:** change the theme tokens first, keeping their names, so every screen picks up the new
colours and type at once. Then rebuild shared components, then one screen group per task.

**Data:** `medicines` gains `shape`, `colour` and `food`, all optional, so phones on the old APK keep
working. Migration and pgTAP, reviewed before merge.

**Decisions**
- 2026-12-13: add `react-native-svg` (rings) and `expo-linear-gradient` (washes, buttons); both are native, so the version becomes 1.1.0 in the same change.
  Why: with `runtimeVersion` = app version, an update published at 1.0.0 would reach installed phones and crash them.
- 2026-12-13: animate with React Native's built-in `Animated`, not Reanimated. Why: entrances, rings and one flying capsule do not need it.
- 2026-12-13: (default) no blur behind frosted cards; use translucent white. Why: blur is slow on older Android phones.
- 2026-12-13: (default) Instrument Serif and Plus Jakarta Sans are bundled (free, open licence). Text stays at or above the design's minimums.
- 2026-12-13: (default) the week strip on Today only shows how each day went; tapping another day is not part of this.
- 2026-12-13: the Group tab is renamed Family.

**Risks:** large font settings with the new serif headings; animation smoothness on family members' phones;
Google sign-in no longer works on the emulator, so signed-in screens are checked there with a made-up user on local Supabase (session written into the debug app).

## Medicine photo, expiry and stock (decided 2026-12-15, unattended)
**Goal:** a medicine can carry a photo of its pack, an expiry date and the quantity left. The quantity
goes down by itself when a dose is recorded as taken. Settings is also redone as a compact list.
(Pill stock was "not now" in Scope; it is in.)

**Storage: a private Supabase Storage bucket** (decided by the user on 2026-12-16, replacing the
unattended choice of Cloudflare R2 before anything was deployed). The photo may show a pharmacy
label (a name, a dose), so who can open a link matters more than image tools.
- *Why:* no new account, card or keys (R2 asks you to go through a checkout, and likely for a
  card); it is already in the stack; the bucket is private and every view is a link that expires
  after an hour, issued only after the database says the asker shares the medicine's group.
- *Cost:* the free plan has about 1 GB, so roughly a thousand photos or more at under 1 MB each.
- *R2 (first choice, dropped):* 10 GB free and free downloads, but a Cloudflare account, a bucket
  and keys made by hand, and request signing in our own code.
- *Cloudinary (rejected):* on the free plan a signed link never expires (an expiring token is a
  paid feature), so anyone who ever holds a link keeps access.

**Design**
- `medicines.expiry_date date`, `quantity numeric(8,2)`, `photo_key text` (all optional). Old apps ignore them.
- Stock is changed only by `set_medicine_stock` (exact values, can clear); photo only by
  `set_medicine_photo`. `update_medicine` / `add_medicine` stay as they are, so installed apps keep working.
- **Deduction in the database**, in `set_dose_status` (so every phone, old or new, deducts once): a
  dose becoming taken subtracts the number at the start of its dose text ("2 tablets" → 2; none → 1),
  never below 0, and the amount is stored on the dose (`doses.quantity_used`); undoing or changing it
  to skipped adds back exactly that amount. Skipped and missed doses never deduct. The quantity is
  in whatever the dose text counts (tablets, drops, ml).
- Photo upload goes through the Edge Function `medicine-photo` (the phone sends a ≤ 1 MB JPEG; the
  function checks the user, group membership, size and JPEG header, then writes to the bucket
  `medicine-photos` with the service role; the bucket has no policies, so the app cannot reach it
  directly). Viewing: the function returns 1-hour links. The photo key is `medicines/<medicine id>/<random>.jpg`.
- The app cannot name a file: `set_medicine_photo` and `reserve_photo_upload` are for the function
  only. Every upload is noted in the purge queue first and taken out when recorded, so a lost answer
  never deletes a photo in use and never leaves an unrecorded one behind.
- Deleting: replacing or removing a photo, deleting a medicine, leaving a group or deleting an account
  queue the old key in `private.photo_purges`; pg_cron calls the same function (shared secret, like
  `send-push`) to delete those objects from the bucket. So "delete my account" also removes the photos.
- The photo is not in any push or WhatsApp message.
- The app shrinks and re-encodes photos (max 1024 px, JPEG ~0.7) with `expo-image-manipulator`, which
  also drops location data; `expo-image-picker` takes the photo or picks one (new native modules, so
  version 1.2.0 and a new APK).
- Until the function is deployed, adding a photo fails with a message; expiry and quantity still work.

**Settings:** one compact list: a profile row (avatar, name, email-free), then grouped rows
(Reminders, Family, About) with a label and a short value or switch each, 56 px high, hairline
dividers; Sign out and Delete account at the bottom as plain rows; destructive things behind the
existing confirmation sheets.

## Who does what
- Planning and architecture: Claude Code on Opus (plan mode / `plan-feature`).
- Implementation: Claude Code on Sonnet by default, to spare Codex's usage limit.
- UI/UX design: Codex `codex -p ui` (GPT-6.2 Astra) or Claude Design.
- Review once per phase (Codex), not per task; security rules and auth are reviewed before merge.
