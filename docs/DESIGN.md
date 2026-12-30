# MedApp Android design

## Design principles

- **Make Today readable at a glance.** Start with the person's name, then the scheduled time, medicine, dose and recorded status. Keep these together when text wraps. “Taken” means someone recorded the dose. “Missed” means the recording window passed without an update.
- **Make it clear who recorded a dose.** Any group member can mark a dose Taken or Skipped, including a caregiver who handed someone their medicine. Confirm the person's name and dose before recording for someone else. A member can also send a nudge. Avoid advice about taking a late dose.
- **Design for older readers.** Use 16sp minimum for body and label text (never under 14sp anywhere) and follow the system font-size setting. Allow multiline labels and vertically growing rows. Keep every interactive target at least 48 × 48dp, including tabs, checkboxes, time controls and Close.
- **Show meaning in three ways.** Each dose status has a distinct icon, a written label and a colour pair. Use WCAG AA contrast of at least 4.5:1 for all text. Screen readers get one spoken status, with the decorative icon hidden.
- **Keep people oriented.** Keep the active group's name on shared screens and the person's name on every editing or sending surface. Preserve typed fields on failure. A failed read gets a retry state, never a message claiming there are no doses.

## Daylight (app 1.5.0)

The current look and navigation, chosen 2026-12-27. It replaces the 2026-12-13 look in
`docs/design/motion/` and `docs/design/claude-design/`, and where the screen map and wireframes below
disagree with this section, this section wins. The states, copy and accessibility rules below still apply.

**Three places**, in one bar resting on the front hill: **Me**, **My medicines** (middle, wider) and
**Family**. Labels always show and may wrap.

| Screen | What it is |
| --- | --- |
| `/today` (Me) | Greeting and a gear (Settings). Today as an arc of the sun, a dot per dose, "n of m taken" under it. The one dose to act on in the middle: Taken, then "Not now" (remind in 10 minutes, or skip) or Undo. |
| `/medicines` | Your medicines: a bar for what is left, low stock and expiry in words too, Add medicine. |
| `/group` (Family) | Faces with one line each, then the person who needs help: Remind and Open their day. |
| `/member/[id]` | **Another person's day, as a card** over the dimmed Family screen, never like your own: no bar, no sky; a header in their colour with their initial, "{name}'s day" and "Back to Family". "n of m taken today" opens their full day; "{name}'s medicines" opens inside the card; **Mark taken for {name}** (asks by name first), then **Remind {name}**. Android Back leaves their medicines, then the card. |
| `/day/[id]` | A sheet with every dose of the day, When needed, the week and a link to history. |
| `/history/[id]`, `/settings` | Pages with a back arrow. |

**Groups and permissions** (2026-12-29) are flat, sectioned pages with no sky (`ModalFrame calm`):
rows at least 56dp, text at least 14sp, each section with its own heading and space.

| Screen | What it is |
| --- | --- |
| `/settings` | Profile, then People and sharing (Groups; Who can edit my medicines), This phone, Language, Account. |
| `/groups` | One card a group: name, faces, whether it sees your medicines (or a Choose box). Create, Join. |
| `/groups/[id]` | "Show my medicines to this group" (asks before turning on), Invite, people under Can edit and Can view only, Leave. |
| `/people`, `/people/[id]` | Everyone once; one person's Can view / Can edit, and what you may do with theirs. |
| `/group/welcome` | After joining or creating: what the group sees, and who may edit (nobody new ticked). |

View only: the person's day with Remind, no Mark taken, Add or Take now, and a line saying so.
Family shows one group at a time with chips, and says "Not shown to this group", never "No doses",
for someone whose medicines it is not shown.

**Sky.** Dawn (05:00), day (11:00), dusk (17:00) and night (20:00), each with a light and a dark set
(`src/theme/sky.ts`). On a person's screen it follows the time of the dose shown, on their clock;
elsewhere the phone's clock. The sky's ink, not the phone's mode, decides the colours of what sits on it;
sheets follow the phone's mode. **Never put dark text on the front hill.**

`useTheme()` answers for whatever is behind the component (`src/theme/sky-context.ts`): bare sky, a card
on the sky, or an ordinary surface. Put new cards in `OnCard` (or use `Card`).

**Dimming.** A veil covers the sky, stars, sun or moon, clouds and far hills, and the front hill gets a
weaker tint (`veils` in `src/theme/sky.ts`): #F7F6FD at 25% (front 8%) under dark ink; #100E1F at 40%
(front 20%) under white ink.

**Components** are in `src/components/sky/`. Instrument Serif for titles and medicine names, Plus Jakarta
Sans for the rest, one weight per file. Buttons and chips are solid, not gradients.

**Motion** (Reanimated, numbers in `src/components/sky/timing.ts`): quick, eased, never bouncing. Do not
call `withSpring` except with `SNAP`. Screens and panels move in 200-260 ms. On Taken the pill flies to
its dot (460 ms) while the next dose is already there to use; the sun and sky follow; all is over in under
900 ms. Never block taps for an animation. Loops (clouds, stars, the floating picture) stop when the
screen is not in front. With "Remove animations" nothing travels and everything is in its final place at
once or after a short fade: never show content only through an animation.

**Large text** (font scale above 1.3): the sun path becomes a count button, clouds and stars go, the bar
and front hill grow, the page scrolls. On a short phone the picture and name shrink.

`src/theme/__tests__/theme.test.ts` checks every sky's ink against its sky, cards and hills; add new
colour pairs there.

## Visual system

For destructive confirmations such as **Delete my account**, use a danger fill with onDanger for its
label and icon, and dangerText for a destructive text action or a field error.

On narrow phones or at large font sizes, put actions below the dose details. Let the bottom bar grow and
wrap its labels. Give scrollable screens bottom clearance for the bar, keyboard and Android system
insets. Reading order follows visual order. Label repeated buttons with their context for TalkBack, for
example “Mark Morning tablet at 8 AM as taken”. Announce updates politely and keep focus on the updated
row. Move focus to a modal's heading on open, then back to its trigger on close.

## Navigation and screen map

Proposed Expo Router routes, relative to the app route directory. Groups in parentheses organize layouts. The root stack resolves session and profile before redirecting. During lookup show “Opening MedApp…” and on failure show “Couldn't open MedApp” with **Try again**. The entry route has no content of its own.

| Route | Presentation and entry |
| --- | --- |
| `(auth)/sign-in` | Google sign-in. New users go to profile setup. Returning users resume their invite, active group's Today, or Group if they have no group. |
| `profile` | Full-screen first setup. Settings reopens the same form for edits. After first save resume a pending invite or enter the tabs. |
| `(tabs)/today` | Default tab for an active group. Notification taps open the relevant member and dose in context. |
| `(tabs)/medicines` | Active group's medicines, filterable by member. |
| `(tabs)/group` | Choose active group, manage membership or start a group. Changing group updates all three shared tabs. |
| `(tabs)/settings` | Personal profile, reminders and account controls. |
| `reminders/setup` | Set up reminders on this device. Open from Settings or from the first reminder prompt on Today. |
| `group/create` | Modal from Group's Create group action. |
| `group/join` | Modal from Group or an invite link carrying a code. Keep that code through sign-in and setup, then show the group for confirmation. |
| `group/invite` | Modal from the active group. Generate and share a code or link. |
| `member/[memberId]` | Detail modal from a Today section or Group member card. |
| `medicine/add`, `medicine/[medicineId]/edit` | Full-height modals sharing one form. Open from Medicines or member detail. |
| `dose/[doseId]/nudge` | Bottom sheet from a dose row in Today or member detail. |

Tab order is **Today · Medicines · Group · Settings**, with a calendar, medicine, people and gear icon respectively. Show the selected tab with an indicator and a selected accessibility state. Tabs stay mounted when a modal opens. Close and Android Back return to the origin, scroll position and group. If a form has edits, ask “Discard your changes?” with **Keep editing** and **Discard**. Successful create or join selects that group and opens Today. If a linked record or membership has gone away, show “This item is no longer available” and a route back to Group.

## Screen wireframes and states

Brackets indicate controls. Each sketch shows the main layout. The state table immediately below gives the replacement content or inline feedback. Examples use fictional people and medicine labels.

### Sign in

```text
MedApp
Keep track of your family's medicines.
[Continue with Google]
```

| State | What the person sees |
| --- | --- |
| Empty | First visit shows the welcome text and Google button. |
| Loading | “Signing in…” in place of the action. |
| Error | “Couldn't sign in. Try again.” Restore the button. Cancelling the Google chooser returns to welcome. |
| Main | Google account chooser opens from the button. Successful sign-in resumes the saved destination. |

### Profile setup and edit

```text
Your profile
Name            [Rin                 ]
Time zone       [Asia/Kolkata       v]
Phone (optional) [+country code …     ]
Your group can use this number to nudge you on WhatsApp.
[Save profile]
```

| State | What the person sees |
| --- | --- |
| Empty | Blank name field, device time zone preselected, optional phone blank. |
| Loading | “Loading your profile…” on entry or “Saving profile…” on submit. |
| Error | “Enter the name your group will see.” Place other field errors by the field. If saving fails, keep entries and offer **Try again**. |
| Main | Show current values, allow changes, then return to the caller on save. |

### Today

```text
Today                         Fern family
Saturday, 12 December
You · Rin                    [View doses]
  8:00 AM   Morning tablet · 1 tablet
            [check icon] Taken · Marked by Rin
  9:00 AM   Example drops · 1 drop
            [clock icon] Pending
            [Taken]  [Skip]

Ari                          [View doses]
  8:00 AM   Morning tablet · 1 tablet
            [alert icon] Missed
            [Taken]  [Skip]  [Nudge]
  8:30 AM   Example drops · 1 drop
            [dash icon] Skipped · Marked by Rin

[Today]   [Medicines]   [Group]   [Settings]
```

| State | What the person sees |
| --- | --- |
| Empty | No group → “Create or join a group to see today's doses.” **Go to Group**. No doses in this group today → “No doses scheduled today.” **View medicines**. Within a populated day keep members with zero rows visible and say “No doses today.” |
| Loading | Date and headings stay in place. Show “Loading today's doses…” on first load. On refresh keep the last successful list visible. |
| Error | “Couldn't load today's doses.” **Try again**. If live updates fail after a successful read, keep the rows and show “Updates paused. Last updated {time}.” **Reconnect**. |
| Main | Own section first (“You · {name}”), then other members alphabetically. Within a section sort by scheduled time, earliest first. **View doses** opens member detail. |

**Day and times.** Group each person's doses by the current calendar day in that member's profile time zone. When a member's zone differs from the viewer's, label their heading with their local date and zone and render the row times in that zone. Respect the device's 12/24-hour preference. Include the date when opening a dose from an earlier notification.

| Recorded status | Badge icon and label | My row | Another member's row |
| --- | --- | --- | --- |
| pending | Clock · Pending | **Taken**, **Skip** | **Taken**, **Skip**, **Nudge** |
| missed | Exclamation in circle · Missed | **Taken**, **Skip** | **Taken**, **Skip**, **Nudge** |
| taken | Check in circle · Taken | Marked by {name} | Marked by {name} |
| skipped | Dash in circle · Skipped | Marked by {name} | Marked by {name} |

Use the stored status. The scheduled backend check runs every five minutes and marks a pending dose missed after 30 minutes. On my own row, **Taken** or **Skip** saves directly. On someone else's row, first ask “Mark Ari's 8:00 AM Morning tablet (1 tablet) as taken?” with **Cancel** and **Mark taken**. For Skip use “as skipped?” and **Mark skipped**. Cancel or Back returns focus to the row without saving.

While saving, lock just that row. On success, show the new badge, “Marked by {name}” from `acted_by`, and the recorded time when available. Show **Undo** to the person who made the change for the configured undo window. On failure show “Couldn't save this dose” with **Try again**. If another member records it first, dismiss any pending confirmation or nudge actions, refresh the row and announce the saved status and actor. A stale confirm or undo must preserve the newer record.

### Medicines

```text
Medicines                     Fern family
[Member: Everyone v]       [Add medicine]
Morning tablet · 1 tablet
For Ari · Daily at 8:00 AM
Added by Rin                       [Edit]
```

| State | What the person sees |
| --- | --- |
| Empty | “No medicines for {name} yet.” **Add medicine** with that member selected. For Everyone, “No medicines in this group yet.” Without a group show **Go to Group**. |
| Loading | “Loading medicines…” Keep a selected member filter visible. |
| Error | “Couldn't load medicines.” **Try again** with the same filter. |
| Main | Group medicines by owner. Show dose, schedule, who added it and **Edit**. Mark stopped medicines “Stopped” in a separate collapsed list. |

### Group

```text
Group
[Fern family v]                  [Invite]
Members
Rin · You                [View member]
Ari                      [View member]
[Create group]            [Join group]
[Leave Fern family]
```

| State | What the person sees |
| --- | --- |
| Empty | “You haven't joined a group yet.” **Create group** and **Join group**. A one-person group says “You're the first member” with **Invite**. |
| Loading | “Loading your groups…” During a group switch show the selected group's name while loading its members. |
| Error | “Couldn't load your group.” **Try again**. A failed switch keeps the prior group selected. |
| Main | Switch named groups with the selector. Member cards open detail. **Leave** expands an inline confirmation naming the group, with **Stay** and **Leave group**. On success select another membership or show the empty state. |

### Settings

```text
Settings
Rin                         [Edit profile]
Reminders                    [On / Off]
                             [Set up reminders]
Group · Fern family          [Manage group]
Account                      [Sign out]
                             [Delete account]
```

| State | What the person sees |
| --- | --- |
| Empty | With no group show “You haven't joined a group yet” with **Go to Group**. If reminders have never been set up, show **Set up reminders**. |
| Loading | “Loading settings…” or “Saving…” beside the changing preference. |
| Error | “Couldn't save this setting.” Restore its last saved value and offer **Try again**. For denied notification permission show “Reminders are blocked” with **Open settings**. |
| Main | **Set up reminders** is always available. Turning reminders on opens setup. The toggle records the person's preference. **Manage group** leads to Group. **Sign out** returns to sign-in. For deletion, expand “Delete your account and its data?” with **Keep account** and **Delete my account**. |

### Set up reminders

The first time Today shows an upcoming dose for **you** on this device, offer **Set up reminders** and **Later**. Later dismisses the prompt. Return anytime through **Settings → Set up reminders**. Each step is optional. Finishing returns to the screen that opened setup.

```text
Set up reminders
1 of 3 · Notifications
Allow MedApp to show reminders on this phone.
[Allow notifications]  [Skip for now]

2 of 3 · Exact alarms
Allow exact alarms to help reminders arrive at the scheduled time.
[Open settings]  [Continue]  [Skip for now]

3 of 3 · Battery optimisation
Allow MedApp to run in the background so reminders can arrive on time.
[Open settings]  [Done]  [Skip for now]
```

| Step | Response and next action |
| --- | --- |
| Notifications | Check the Android notification permission on entry and on return from system settings. If granted, show “Notifications allowed” and **Continue**. If denied, show “Notifications blocked” with **Open settings** and **Skip for now**. If undecided, **Allow notifications** opens the system prompt. Dismissing the prompt keeps the step available. **Skip for now** moves to Exact alarms without requesting permission. |
| Exact alarms | **Open settings** opens the relevant Android settings. On return, restore the explanation and actions, whether the person allowed access, declined, or made no change. **Continue** or **Skip for now** moves to Battery optimisation. |
| Battery optimisation | **Open settings** opens Android battery settings. On return, restore this step. **Done** or **Skip for now** closes setup. |

Standard Expo modules expose notification permission. Reading exact-alarm access or battery-optimisation exemption would require a native module. For both settings, show the explanation and **Open settings** without a permission status. Opening a settings page or skipping a step never counts as a grant. If the device cannot open a specific settings page, offer the app's Android settings instead.

### Create group

```text
[Close]  Create group
Group name       [Fern family         ]
[Create group]
```

| State | What the person sees |
| --- | --- |
| Empty | Blank name with a persistent “Group name” label. |
| Loading | “Creating group…” and a busy submit button. |
| Error | Blank name → “Enter a group name.” Save failure → “Couldn't create the group.” Keep the name and offer **Try again**. |
| Main | Name entered. Create adds the creator as a member, selects the group and opens Today. |

### Join group

```text
[Close]  Join group
Invite code        [code from invite]
[Check code]
Fern family
Group members can see each other's medicines.
[Join Fern family]
```

| State | What the person sees |
| --- | --- |
| Empty | “Enter the code from your invite.” For a link, prefill the code and check it. |
| Loading | “Checking invite…” or “Joining group…” during the corresponding step. |
| Error | Unknown → “Check the code and try again.” Expired or used up → “This invite has expired” or “This invite has been used up”, then “Ask for a new invite.” Rate limit → “Too many attempts. Try again later.” Network failure keeps the code with **Try again**. |
| Main | After lookup, show group name and explicit join button. Changing the code clears the preview. Existing members see **Open group**. |

Row level security prevents non-members from reading groups or invites directly. **Check code** calls a signed-in-only `SECURITY DEFINER` database function with the full invite code. It returns only invite status and, for a usable invite, the group name. The status can indicate an existing membership. Use long, cryptographically random codes and enforce rate limiting server-side before lookup. Checking a code leaves membership and use count unchanged. **Join** submits the code again and atomically validates it, consumes a use and adds membership. For an existing member, **Open group** resolves the code to their group without consuming another use.

### Invite

```text
[Close]  Invite to Fern family
Invite code         {code}   [Copy code]
Valid until {date and time}
[Share invite link]
```

| State | What the person sees |
| --- | --- |
| Empty | “Create an invite for someone in your family.” **Create invite**. Expired or exhausted codes show the reason and **Create new invite**. |
| Loading | “Creating invite…” until the code and link are ready. |
| Error | “Couldn't create an invite.” **Try again**. Share failure keeps the copy action available. |
| Main | Readable and selectable code, expiry, remaining uses if limited. Copy announces “Code copied”. Share opens the Android share chooser. |

### Member detail

```text
[Close]  Ari                 Fern family
Today's doses
  8:00 AM · Morning tablet · 1 tablet
  [alert icon] Missed
  [Taken]  [Skip]  [Nudge]
Medicines
  Morning tablet · Daily           [Edit]
  Added by Rin
[Add medicine for Ari]
```

| State | What the person sees |
| --- | --- |
| Empty | “No doses today.” If there are no medicines, “No medicines for {name} yet.” **Add medicine for {name}**. |
| Loading | Named heading when known, then “Loading member details…”. |
| Error | “Couldn't load this member.” **Try again** on a read failure. For a missing or inaccessible record show “This item is no longer available” with **Back to Group**. |
| Main | Reuse Today's row and action rules. Show the member's medicines with attribution. After the history feature lands, append dated history and streaks beneath today's list. |

### Add and edit medicine

```text
[Close]  Add medicine / Edit medicine
For                 [Ari                v]
Medicine name       [Morning tablet      ]
Dose                [1 tablet            ]
Time                [8:00 AM] [Add time]
Repeat              [Every day / Select days]
Starts              [12 Dec]   Ends [None]
Notes (optional)    [                    ]
Everyone in Fern family can see this medicine.
[Save medicine]
Edit only: Added by Rin   [Stop medicine]
```

| State | Add | Edit |
| --- | --- | --- |
| Empty | Start with the member in context (otherwise self), blank name and dose, today's start date, Every day, and **Choose time**. | Missing record → “This medicine is no longer available.” **Back to medicines**. |
| Loading | “Loading members…” or “Saving medicine…”. | “Loading medicine…” before filling the form. While saving, keep all fields visible. |
| Error | Show field guidance such as “Choose at least one time” and “Choose at least one day”. Keep values on save failure. | “Couldn't save changes.” Preserve edits and offer **Try again**. Failed stop keeps the medicine active. |
| Main | Any group member can add for a member. Show the owner's time zone beside the time controls. | Populate all stored values and schedules. Show attribution and the owner's name. **Stop medicine** expands “Stop future reminders for {medicine}?” with **Keep medicine** and **Stop medicine**. |

Each schedule time has its own repeat choice. “Select days” reveals seven named, individually selectable weekday controls. **Add time** adds another time and repeat pair with **Remove time**. Preserve different weekday sets on edit. Require a name, dose, member, start date and valid schedule. An optional end date must be on or after the start date. Save returns to the origin. Stopping preserves earlier records.

### Nudge sheet

```text
[Close]  Nudge Ari
Morning tablet · 8:00 AM
[alert icon] Missed
[Send app nudge]
[Open WhatsApp]
You review the message in WhatsApp and tap Send.
Recent nudges
Rin · App nudge · {time}
```

| State | What the person sees |
| --- | --- |
| Empty | No history → “No nudges for this dose yet.” Missing phone → “{name} hasn't added a WhatsApp number.” Keep the app option. |
| Loading | “Checking dose…” before enabling actions, then “Sending nudge…” during a push request. |
| Error | Push failure → “Couldn't send the nudge.” **Try again**. WhatsApp launch failure → “Couldn't open WhatsApp.” Return to channel choices. |
| Main | Show channels for another member's pending or missed dose. On push acceptance show “Nudge sent” and its time. During the 15-minute per-dose push limit show “You can send another app nudge at {time}.” On status change show “This dose is now {status}” and **Close**. |

Use the recipient's saved international number and URL-encoded message in the WhatsApp link. Label a launch in history “Opened WhatsApp”. Only the sender can confirm Send in WhatsApp. Keep that distinction in history across app restarts.

## Component inventory

| Component | Props in words |
| --- | --- |
| ScreenFrame / ModalFrame | Title, group or person context, content, scroll insets, close or back action, unsaved-changes flag and initial focus target. |
| TabBar | Four destinations with icon, visible label, selected state and navigation action. |
| Button | Visible verb, primary or secondary style, optional icon, accessible label, press action, busy state, disabled reason. |
| MemberCard | Display name, self flag, optional role or summary, detail action. |
| MemberSection | Member, local date and zone, ordered dose rows, section empty text, detail action. |
| DoseRow | Dose ID, owner, viewer, medicine, dose text, scheduled and recorded times, status, actor ID and display name, eligible actions, save state and undo expiry. |
| StatusBadge | One dose status. Looks up its icon, label, fill and on-colour together. |
| MedicineCard | Name, dose, owner, schedule summary, active state, added-by name and edit action. |
| LabeledField / MemberPicker | Label, value, change action, help or error text, required state. Member picker also gets eligible group members and selected ID. |
| TimePicker / ScheduleEditor | Local time, owner's zone, device time format, repeat mode, selected weekdays, change, add and remove actions. |
| DateField | Local calendar date, label, earliest allowed date, change action, optional clear action for the end date. |
| StatePanel / InlineFeedback | State, message, optional recovery action, busy announcement and last updated time when showing saved rows. |
| NudgeSheet | Recipient, current dose and status, phone availability, push eligibility time, channel actions and dated history. |
| ConfirmAction | Subject name, consequence, cancel and confirm labels, busy state and result. Used for recording another person's dose, stopping a medicine, leaving a group and deleting an account. |

## Copy for reminders and nudges

For both remote push types, describe the event in the title and body and include only the opaque IDs needed to open the row. Omit medicine names, dose amounts, times and people's names from the entire payload, including custom data and links. After the person opens MedApp, check the session and group access, then load the details. If access or the row is gone, show “This item is no longer available” with **Back to Group**.

| Surface | Title | Body and actions |
| --- | --- | --- |
| Local reminder to owner | Medicine reminder | “{medicine} · {time}.” **Taken** records this dose. **Snooze 10 min** schedules a repeat for the same dose and confirms “Reminder moved to {newTime}.” |
| Missed alert to group | Missed dose | “A dose in your group was marked missed.” Tap to open the relevant dose. |
| Push nudge to owner | Dose nudge | “Someone in your group nudged you to check a dose.” Tap to open the owner's row. |
| WhatsApp draft | Editable message | “Could you check MedApp when you have a moment?” Prefill only this generic text. |

Use private lock-screen visibility by default for the on-device reminder channel (`AndroidNotificationVisibility.PRIVATE`). The local reminder may show the medicine name when unlocked. Keep the public lock-screen preview generic and respect Android's user-controlled privacy settings. [Expo notification channel visibility](https://docs.expo.dev/versions/latest/sdk/notifications/#androidnotificationvisibility)

Each dose can be snoozed at most twice. A snooze schedules a full 10 minutes from the tap. Offer it only while the dose is pending, fewer than two snoozes have been used, and the new time falls **before** the original scheduled time plus 30 minutes. At the cutoff the dose is due to be marked missed. Recheck at tap time to handle old notifications, and cancel outstanding repeats when the dose is recorded. Snoozing never shifts the original scheduled time or the missed cutoff.

## Open product choices

- How long should **Undo** remain available after recording a dose? Use the configured expiry time in the confirmation.
