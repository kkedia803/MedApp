# Figma design brief: MedApp redesign

Read first: `docs/design/ui-ux-research.md`, `docs/DESIGN.md`, `src/theme/tokens.ts`. Do not
read `.env` files. Change nothing in the repository.

## Product
Android medicine tracker for a family. Users range from young adults to people over 70. Tabs:
Today, Medicines, Family (today called Group), Settings. A dose is pending, taken, skipped or
missed. Any member may record another's dose (with a confirm step) or nudge them. Lock-screen
pushes never name a medicine or a person. Built with React Native + Expo, so design only what is
practical there.

## Direction
Calm, warm and confident; not clinical, not childish. Keep the deep green identity, add one warm
accent. Status is always icon + word + colour. Body text 18sp or more, targets 48dp or more, text
contrast 4.5:1 or more, layouts that survive 1.3x font size. No rewards, pets or broken-streak
warnings. Frame size 412 x 915. Use made-up people and medicines only.

## Figma limits (free Starter plan) - follow strictly
- **One file**, `MedApp Redesign`, already created: https://www.figma.com/design/N3hqRqNdPPrVTnX9asUTtU
  Never create another. It has with at most 3 pages: `Foundations`, `Screens`, `States`.
- About **20 read calls a month** (get_screenshot, get_metadata, get_design_context and similar).
  Use at most **3 per stage**. Assume write calls may count too: use few, large, well-planned
  `use_figma` scripts, and have each script return what you need to verify it (node names,
  sizes, overflow checks) instead of reading it back.
- Variables: one mode only. Show dark mode as separate frames.
- No prototype connections.
- Reuse components and auto layout. If a call fails, fix the cause; never retry blindly. If you
  hit a rate limit, stop and report.

## Stages (do only the stage you are asked for)
1. **Direction.** Foundations: colour, type, spacing, radius variables and styles;
   icon set; the core components (button, status badge, dose card, next-up card, family avatar
   with progress ring, bottom bar with icons). Screens: **Today** (light) with a next-up card, a
   family strip and doses grouped by time of day.
2. Guided add-medicine (3 steps), Medicines, person detail with week view.
3. Family, invite, join, nudge sheet, settings, sign-in, reminder setup.
4. Dark mode for the main screens; empty, loading, error and offline states; developer notes.

## Report after each stage
File URL, frames created, decisions made with one line of why, tool calls used (read / write),
anything you could not do.
