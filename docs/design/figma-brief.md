# Figma design brief: MedApp redesign

Read first: `docs/design/ui-ux-research.md`, `docs/DESIGN.md`, `src/theme/tokens.ts`. Do not
read `.env` files. Change nothing in the repository.

## Product
Android medicine tracker for a family. Users range from young adults to people over 70. Tabs:
Today, Medicines, Family (today called Group), Settings. A dose is pending, taken, skipped or
missed. Any member may record another's dose (with a confirm step) or nudge them. Lock-screen
pushes never name a medicine or a person. Built with React Native + Expo, so design only what is
practical there.

## Direction (approved by the owner on 2026-12-13)
The approved design is in `docs/design/motion/`: `premium.html` (Welcome, Today, Family and the
nudge panel) and `screens-2.html` (Medicines, Add medicine, Person), sharing `premium.css`.
**Match it closely**; look at the two `*-still.png` images first. It supersedes the earlier green
and blue directions and `docs/DESIGN.md`'s colours.

- Type: **Instrument Serif** for screen titles and big numbers, with one italic gradient word in
  a title; **Plus Jakarta Sans** for everything else.
- Colour: ink `#17143A`, muted `#6E6A8F`, indigo `#4338CA`, violet `#7C5CE0`, coral `#FF7A6B`,
  amber `#FFC46B`, green `#1F9D74`, canvas `#F7F6FD`. Gradients: indigo to violet for primary
  actions and hero cards; coral to rose to plum for anything missed; lilac or peach screen washes.
- Depth: frosted white cards, large radii (24 to 32), soft coloured shadows.
- Artwork: the original 3D renders in `docs/design/motion/art/`.
- **Larger text than the mock-up** (older family members): medicine names and actions 18sp,
  body 16sp, nothing under 14sp. Targets 48dp or more, text contrast 4.5:1 or more, survives
  1.3x font size. Status is never colour alone. Let screens scroll rather than shrink.
- Frame size 412 x 915. Bottom bar always shows all four names. Made-up data only.
- Motion is specified by the HTML (timings are in its CSS). Figma needs no prototype; write the
  motion down as short developer notes beside the screens.
- Never upload or copy anything from `assets/ref/` (other people's work).

## Figma limits (free Starter plan) - follow strictly
- **One file**, `MedApp Redesign`, already created: https://www.figma.com/design/N3hqRqNdPPrVTnX9asUTtU
  Never create another. It has at most 3 pages: `Foundations`, `Screens`, `States`.
- About **20 read calls a month** (get_screenshot, get_metadata, get_design_context and similar).
  Use at most **3 per stage**. Assume write calls may count too: use few, large, well-planned
  `use_figma` scripts, and have each script return what you need to verify it (node names,
  sizes, overflow checks) instead of reading it back.
- Variables: one mode only. Show dark mode as separate frames.
- No prototype connections.
- Reuse components and auto layout. If a call fails, fix the cause; never retry blindly. If you
  hit a rate limit, stop and report.

## Stages (do only the stage you are asked for)
Old stage 1 frames are superseded: move them into a section named `Old (superseded)` well away
from the new work instead of deleting them.
1. **Approved look.** Update variables and styles; core components (buttons, week strip, day ring,
   next-up card, dose row, person row with progress ring, bottom bar). Screens: **Welcome**,
   **Today**, **Family**, **Nudge panel**, **Nudge sent**.
2. **Medicines**, **Add medicine** (3 steps), **Person** detail with week view.
   The steps must hold the app's real fields (`src/features/medicines/medicine-form.tsx`,
   `schedule-editor.tsx`):
   - Step 1 "What": For (member chips), Medicine name, shape and colour, Dose (free text in the
     app, with the stepper as a shortcut).
   - Step 2 "When": one or more times (add, remove), each Every day or Select days; food
     (before, after, any time) is a new optional choice.
   - Step 3 "Check": Starts, Ends (optional), Notes (optional), a summary card, the line
     "Everyone in <group> can see this medicine", and Save medicine.
3. The remaining screens. Read each file under `src/features/` first and keep its real wording,
   fields and actions; do not invent features.
   - **Edit medicine** and its **Stop medicine** confirmation (`medicines/medicine-form.tsx`).
   - **Create group**, **Invite** (code, expiry, uses left, share, copy), **Join group** (code,
     then the found group), **Manage group** (switch, invite, members with Admin mark, remove
     member, leave group with its confirmation) (`groups/`).
   - **Settings** (`settings/settings-screen.tsx`: profile, reminders on this phone, set up
     reminders, group, sign out, delete account) and the **delete account** confirmation.
   - **Profile setup** / **Edit profile** (name, time zone, optional phone) (`profile/`).
   - **Reminder setup**, all three steps: Notifications, Exact alarms, Battery optimisation
     (`reminders/setup-screen.tsx`).
   - **Record for someone else**: the confirmation sheet (`doses/dose-row.tsx`).
   Confirmations are bottom sheets like the nudge panel. Destructive actions are quiet until
   the confirmation, where the button is coral-to-rose with dark text.
4. Dark mode for the main screens; empty, loading, error and offline states; developer notes.

## Report after each stage
File URL, frames created, decisions made with one line of why, tool calls used (read / write),
anything you could not do.
