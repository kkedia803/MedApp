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
  15 minutes later, if still missed, everyone who can see it gets one push alert.
- **Push:** the database queues pushes and calls the `send-push` Edge Function, which only
  accepts the database's secret. A silent push tells a phone to resync its reminders when
  someone else records its owner's dose or changes their medicines.
- **Today screen:** every member's doses for today with status, kept live with Realtime.
- **Nudge:** button on a pending or missed dose. Push goes through an Edge Function
  (rate-limited: one nudge per dose per 15 minutes); WhatsApp opens a prefilled message.

## Security (health data)
- RLS on every table from the first migration. A medicine and its doses belong to the person
  who takes it: others see them only through a group that person shows them to, and change
  them only with that person's "can edit" ("One medicine, many groups").
- pgTAP tests prove a user from another group sees nothing, and that "view only" can change
  nothing.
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
- 2026-12-12: (default) Any group member can add or edit medicines for any member; each medicine shows who added it. Replaced 2026-12-29.
- 2026-12-12: (default) All medicines are visible to the whole group; a "private" flag can come later. Replaced 2026-12-29.
- 2026-12-12: (default) Missed after 30 minutes; nudges limited to one per dose per 15 minutes.
- 2026-12-13: (default) Missed alert at 45 minutes, so a Taken tapped offline can arrive first; none for doses over 6 hours old.
- 2026-12-12: (default) Any member can mark another member's dose Taken / Skipped, shown as "Marked by {name}" (caregivers).
- 2026-12-12: (default) Push and WhatsApp messages never include medicine names; on-phone reminders do, hidden on the lock screen.
- 2026-12-12: (default) Snooze is 10 minutes, at most twice, never past the 30-minute missed cutoff.
- 2026-12-12: (default) Leaving a group deletes your medicines and doses there; admins can remove members. Deleting replaced 2026-12-29.
- 2026-12-12: (default) Invites: 1 use, 7 days by default; any member can create one.
- 2026-12-12: (default) A dose can be marked from 1 hour before it is due; its owner can always correct someone else's record.
- 2026-12-12: (default) At most one dose per schedule per day; a time changed after it has passed applies from tomorrow.

## One medicine, many groups (approved 2026-12-29)

**Goal:** a medicine is added once, has one reminder and one count, and every group its owner
chooses can see it. The owner decides who may edit. Settings and the group screens are laid out
in clear sections. Tasks #71 onwards.

**Rules**
| Question | Rule |
| --- | --- |
| Who owns a medicine | The person who takes it. |
| Who sees it | The owner, and everyone in a group the owner shows their medicines to. |
| Who can send a reminder | Anyone who can see it. |
| Who can add, change, stop, set stock or photo, record a dose | The owner, and people who can see it and have "can edit" from the owner. |
| Where "can edit" lives | On the pair (owner, person), for every group they share. Only the owner changes it; a group admin cannot. |
| Leaving, being removed | Medicines and history stay with the owner. Nothing is deleted. |
| No group | Me, My medicines, reminders, stock and history all work. |

**Data** (`20261229000001_care_permissions.sql`)
- `care_permissions (owner_id, editor_id, can_edit)`; "no" is kept as a row so Realtime can send it.
- `group_members.shares_medicines`: `true` shows all, `false` shows none, `null` (not asked)
  shows only medicines whose home group it is, which is what the group saw before.
- `medicines.group_id` is now the **home group**, nullable, kept so that older apps can list by
  group. `doses.group_id` follows it by trigger. The cascades that deleted medicines on leaving are
  gone; the doses key no longer includes the group (a key with a null column is not checked).
- `push_tokens.app_level`: 1 older app, 2 lists by person.
- At migration: everyone sharing a group may edit each other (as before); people in one group show
  it everything; people in several are `null`. Tested on data made under the old schema: what each
  person could read and edit was identical before and after.
- No refusal for lack of permission uses `42501`: installed apps read it as "try again later".
  Doses: `PT409` (detail `view-only`). Saving: `PT426` (older apps: "Update MedApp").

**Product decisions** (the owner, 2026-12-29): a per-group "Show my medicines to this group"
switch; current members keep edit rights; view only cannot add for others; after joining, ask who
may edit; view only still gets missed-dose alerts.

**Where the build differs from the approved technical plan** (each the safer choice)
- A medicine's home moves only when it has none or its group is switched off. "Prefer the oldest
  group shown to" would have taken a medicine away from a group not yet asked when the owner said
  yes to another.
- A row written directly cannot name a home group the writer is not in.
- The older app's "create a group" takes in groupless medicines only for someone with no other
  group, and only active ones; the new app takes in none until the owner says yes.
- Doses take their medicine's group by trigger, whatever is written.
- Settings' one-time question is on Family, not Me: on Me it pushed the Taken button off the screen.

**Accepted limits**
- Someone in one group before the release shows it everything. If they later add a medicine "in"
  a second group from an older app, the first group sees it too.
- Older apps: "Leave group" and "Remove" still say medicines are deleted (they are kept and keep
  reminding); with no group they cannot list them (update, or create a group). A person who
  switched sharing off shows there as "No doses today". A view-only refusal reads "already changed".
- A screen already showing something keeps it until it next loads, when access is removed; a photo
  link lasts up to an hour. Names of people in groups you are not in show as "Someone else", though
  their ids can be seen on records you can read.
- "These look the same" matches names only; nothing is merged, and streaks still count both copies.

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

**Design** (who may see and change these follows "One medicine, many groups")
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

## Daylight, second pass (2026-12-28)

**Why.** On a phone the redesign felt slow because everything bounced (Reanimated 4 springs default to
mass 4), and another person's day looked exactly like your own. The owner approved a revised design.
Where this differs from the section below, this wins. Tasks #66 onwards.

**Decisions** (by the owner unless marked (default))
- One bottom bar in one line: Me, My medicines, Family. My medicines is its own tab; the handle is gone.
- Motion is quick and never bounces. Numbers are in `src/components/sky/timing.ts`; the only spring is the
  drag snap-back, with its mass given and a damping ratio of 1 (a test checks every spring).
- The scenery is dimmed a little on morning and day skies, more on dusk, night and in dark mode.
- Another person's day is a card over the dimmed Family screen in their colour, not a sky screen.
- A Taken shows at once and the next dose is usable; a failed or refused save brings the dose back.
- (default) A second tap within 500 ms is ignored, so a double tap cannot record two doses.
- (default) On the card a missed dose leads, ahead of one still to come, as that is why Family sent you there.
- (default) Android's own animations stay for pushed pages (`fade_from_bottom`, no custom duration on
  Android) and for the confirmation sheets (React Native `Modal`).
- No native package or config change and the version stays 1.5.0, so this can reach 1.5.0 phones as an
  over-the-air update.

## Daylight redesign, app 1.5.0 (2026-12-27)

**Goal:** make the app simple in concept (two places, one thing to do) while keeping the sky, hills,
stars and motion. Look and screens: `docs/DESIGN.md`, "Daylight". Tasks #58 onwards. (1.3.0 stays reserved.)

**Decisions** (by the owner unless marked (default))
- Daylight theme, with the button area resting in the hill; clouds, hills, stars and animations stay.
- Two places, Me and Family. My medicines comes up by swipe or a visible labelled handle; bars show what
  is left and low stock is said in words. Tapping a person opens the same screen as yours. Settings is a
  gear on Me.
- No database, function or push change: 1.4.0 and 1.2.0 phones share the server as before.
- (default) Reanimated and worklets become direct dependencies (the versions Expo SDK 58 names), so this
  needs a new APK: `runtimeVersion` follows the version, which keeps the update away from 1.4.0 phones.
  This replaces the 2026-12-13 choice of the built-in `Animated` only; small loops still use it.
- (default) Gestures use React Native's `PanResponder`; no gesture package, no haptics.
- (default) "Remind me in 10 minutes" inside the app uses the notification's snooze and its limits, and is
  offered only for your own dose once it is due (earlier, it would bring the reminder forward).
- (default) A full stock bar is 30 days of doses, or 30 doses of an as-needed medicine: there is no pack size.
- (default) Morning, Afternoon, Evening and Night are shortcuts for 8:00, 14:00, 18:00 and 21:00; the
  stored times are as before.
- (default) The reminder set-up offer takes the sun path's place until answered.
- (default) The red count on the Family tab is the number of other people with a missed dose today.

**Gone:** the Medicines and Settings tabs, the member filter chips, the day ring and "next up" card, the
Morning / Afternoon / Night headings, the date on Today.

## Product features, app 1.4.0 (2026-12-26)

Branch `claude/product-features`, tasks #50 onwards in `docs/TASKS.md`. (#37-49 and 1.3.0 belong to the
postponed "make it safe" phase.) This brings widgets, and Hindi, into scope.

**Constraints**
- Phones on 1.2.0 share groups with upgraded phones and use the same database and functions. New server
  code must not break them or show them something wrong. Existing migrations are not edited.
- Deploy order: migrations, then `send-push`, then the 1.4.0 APK. Nothing is deployed from this work.

### A. More schedule types

**Data** (new migration `..._repeat_kinds.sql`)
- `medicines.repeat_kind text not null default 'weekly'`: `weekly` (today's behaviour), `interval`,
  `monthly`, `as_needed`. `medicines.repeat_every smallint`, 2 to 90, set only for `interval`.
  The start date is the anchor: `interval` is due every N days from it; `monthly` on its day of the month,
  or the month's last day when the month is shorter.
- Times of `interval` and `monthly` medicines live in a **new table** `repeat_times (id, medicine_id,
  time_of_day)`, not in `schedules`. 1.2.0 reads only `schedules`, so it shows "No times set" for these
  instead of a wrong "Daily". One medicine has one kind; `as_needed` has no times at all.
- `private.slots_on(medicine, date)` is the one definition of what is due on a day. `wanted_doses`, the
  keep-passed-dose rule and `is_still_scheduled` use it (or both tables). The "one dose per time per day"
  check is also scoped to the medicine.
- `doses.as_needed boolean not null default false`, with `check (not as_needed or status in
  ('taken','skipped'))`: an as-needed dose can never be pending, so never missed, nudged or reminded.

**Saving.** `add_medicine` / `update_medicine` are replaced by versions with two more optional arguments,
`p_repeat_kind` and `p_repeat_every`. An entry in `p_schedules` keeps its id when a medicine changes kind
(the row moves between the two tables), so a time already recorded today is not asked for again.
A caller that sends no kind (1.2.0) may save only `weekly` medicines; for any other it gets `PT426`
(1.2.0 says "Couldn't save changes.") and nothing changes. Stopping from 1.2.0 works.

**As needed.** `record_as_needed_dose(dose_id, medicine_id)` adds a `taken` dose at now, takes stock, and is
safe to repeat with the same id. A second one within a minute is refused (two people tapping). Undo goes
through `set_dose_status(…, 'pending')`, which **deletes** an as-needed dose and returns it as pending, so
1.2.0's Undo works and cannot create a missed dose. Realtime does not publish deletes, so the medicine row
is touched to make other phones reload. Recording needs a connection (not queued offline).

**Consumers**
| Consumer | Change |
|---|---|
| Server dose generation | `slots_on`; triggers also on `repeat_kind`, `repeat_every`, `repeat_times` |
| Missed detection, push | none beyond `is_still_scheduled`; as-needed is excluded by the constraint |
| On-device reminders (`plan.ts`) | none: built from pending doses |
| Stock days left | `interval`, `monthly`: walk the calendar to the first dose that cannot be covered; `as_needed`: no estimate, "low" at 5 doses or fewer |
| History, streaks, week | as-needed doses are listed as "When needed" and never counted |
| Today, Family, member page, Medicines, day ring | as-needed doses not in "x of y"; a "When needed" list with **Take now** |
| Schedule text | "Every 3 days at …", "Monthly on day 5 at …", "Only when needed" |

**UI.** The form's "When is it due?" step gets "How often": Days of the week, Every few days, Monthly,
Only when needed. Days of the week is today's editor unchanged. Every few days has a stepper for N and
both new kinds use times without weekday chips and show the first day (the start date). Take now for
someone else, or again within 4 hours, asks first and says when it was last taken.

### B. Low-stock and expiry alerts
**On the phone, not from the server.** The phone already syncs after every recorded dose, on a resync push
and every 15 minutes, and the days-left rule already lives in the app. No new tables or deploy.
- Who: the medicine's owner, and whoever added it (a caregiver). Active medicines only.
- **Low**: 7 days of doses or fewer (as-needed: 5 doses or fewer). **Out**: none left. Shown once each time
  a medicine enters that state; refilling resets it.
- **Expiry**: at 10:00 on the phone, 30 days before, 7 days before and on the day. Future ones are scheduled
  ahead, so they arrive without opening the app. For one already past a mark, one alert at once.
- One notification per kind and date, never one per medicine, and no medicine or person names:
  "Medicine running low" / "Open MedApp to check which one."; "Medicine expiry" / "A medicine is close
  to its expiry date." Channel "Stock and expiry". Tapping opens Medicines.
- What was already alerted is kept on the phone by medicine id. Turning "Reminders on this phone" off stops
  these too. Sign-out cancels them and forgets the record.
- Rejected: server push (needs a second copy of the stock rules in SQL). Limit: other family members are
  not alerted, and 1.2.0 phones get none.

### C. Hindi and larger text
- `src/i18n/`: `en.ts` defines the shape, `hi.ts` must match it (TypeScript checks). Strings with values
  are functions, so no format library. `strings()` for plain code, `useStrings()` / `useTheme()` re-render
  screens when the language changes. Background tasks load the saved choice before writing any text.
- Settings → Language: Phone language (default), English, हिन्दी. Kept per phone, also when signed out.
- Dates, weekday and month names, times, schedules, errors, accessibility labels, reminder channels,
  buttons and notices are all translated. Android's own date and time pickers follow the phone's language.
- Push: `push_tokens.language` (`en` or `hi`); `register_push_token(token, language default 'en')`, so
  1.2.0 keeps working; `claim_pushes` also returns it; `send-push` picks the text. Old function and new
  database, or the reverse, still send English.
- The WhatsApp draft follows the sender's language (they read it before sending) and names nothing.
- Fonts have no Devanagari: in Hindi the theme uses the system font with weights, taller lines, no
  letter spacing and no italic.
- Large text: at font scale above 1.3, rows with a picture, words and a badge or button stack; fixed-size
  drawings (ring, week strip, bars) keep their existing cap.

### D. Home screen widget
- `react-native-android-widget` 0.26.1 (MIT), with its config plugin. Chosen over `expo-widgets` 58,
  whose Android side is new and off unless enabled. Verified by building the Android app.
- Shows the signed-in person's next dose: day and time, how many medicines are due then, and names **only if**
  Settings → "Show medicine names on widget" is on (off by default; the names are not even stored for the
  widget while off). A dose stays as "Due now" for 30 minutes.
- Each sync writes a small snapshot (next 7 days of pending doses, minus taps not yet sent) and redraws.
  Android also redraws every 30 minutes. The text always carries the date, so a late redraw is not wrong.
- Signed out, or a snapshot for another account: "Open MedApp", no data. Sign-out and account deletion
  clear the snapshot and redraw. Kept off the lock screen. Tapping opens the app.

### Edge cases
- Monthly from the 31st, February, leap years; interval across months and clock changes; start date edited
  (moves the anchor); end date; time zone change.
- A medicine changed between kinds after today's dose was recorded: no second dose for the same time.
- 1.2.0: sees new kinds as "No times set" with correct doses on Today; counts as-needed doses in its
  totals; cannot edit the new kinds (so also not their stock); may undo an as-needed dose.
- Alerts: refilled then low again; expiry date changed; many medicines at once; offline (nothing new).
- Language changed: scheduled reminders are rewritten by the next sync.

### Tests
pgTAP: generation per kind, anchors, clamping, never-missed, old-caller saving, as-needed record/undo/stock,
privileges, token language. Jest: form values and screens per kind, schedule text, days left, history and
totals without as-needed, alert planning, dictionaries (same keys, no empty text, accent inside its title,
no medicine names in pushes), language switching, widget snapshot and view (names hidden, signed out).

### Order
1. Schedule kinds: database, then app. 2. Alerts (needs the days-left rule). 3. Language and large text
(after 1 and 2 so their strings exist). 4. Widget. 5. Android build, review, docs, PR.

### Review of this approach (2026-12-26, fresh review agent) and what changed
These override the text above where they differ.
1. **A save could delete today's doses** partway through (generation ran after each statement, while a
   time was in neither table). Now the save holds generation back and runs it once at the end, through
   `private.regenerate_doses` (checks the caller's group). Tests assert dose ids survive a change of kind.
2. **No resync for the new data.** Added triggers for `repeat_times`, `repeat_kind`, `repeat_every`, and a
   resync when an as-needed dose is recorded or undone.
3. **Scheduled expiry alerts would repeat.** The phone records each mark with its fire time; a passed time
   counts as delivered; unfired entries are dropped when alerts are cancelled; only the latest passed mark
   is shown.
4. **Hindi dose text would corrupt stock** ("500 मिग्रा" as 500 tablets). Both amount rules now read
   Devanagari digits and Hindi strength units, and keep vowel signs in a word. The dose stepper knows the
   Hindi unit words.
5. **Widget and alerts went stale** when reminders were off, offline or after a tap. They update whether or
   not reminders are on for the widget (alerts still follow the switch); marking and withdrawing redraw it;
   all snapshot writes and clears run one at a time; "show names" resets on sign-out.
6. **As-needed medicines vanished** from the Medicines list after Take now, and Today showed "A quiet day".
   As-needed doses are left out of "due today", and Today loads the as-needed medicines.
7. **As-needed rules, spelled out:** group member; medicine active, `as_needed` and within its dates;
   medicine locked before the one-minute check; a repeat of the same id answered first. Undo returns the
   stock before deleting and returns a higher revision (1.2.0 ignores a lower one).
8. **Grants:** `insert (id)` on `schedules` and `repeat_times`; insert and update on the two new columns,
   with a check that `repeat_every` is set exactly for `interval`; dropped and recreated functions revoke
   from `public` again. A language change re-registers the push token.
9. **Low-stock misfires:** undo then take again no longer re-alerts (reset only when the quantity rises by
   more than one dose); a medicine whose stock reaches its end date is not low; a failed load changes
   nothing.
10. **Accepted for 1.2.0:** it counts as-needed doses in its totals, streak and week bars, and lists a
    taken one as that day's dose.
11. English constants fixed at import become functions, so they follow a language change.

### As built (differs from the text above)
- Large text: rows let the badge or button wrap to its own line (`useSideBySide`) rather than stacking
  every part.
- The widget's name and description in Android's widget picker, and the camera permission text, are
  English only: they come from `app.json`.
- Changing the language inside the app rewrites waiting stock alerts too. Changing the phone's own
  language rewrites dose reminders at the next sync, but not stock alerts already scheduled.

