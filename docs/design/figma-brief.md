# Figma design brief: MedApp redesign

Read first: `docs/design/ui-ux-research.md`, `docs/DESIGN.md`, `src/theme/tokens.ts`. Do not
read `.env` files. Change nothing in the repository.

## Product
Android medicine tracker for a family. Users range from young adults to people over 70. Tabs:
Today, Medicines, Family (today called Group), Settings. A dose is pending, taken, skipped or
missed. Any member may record another's dose (with a confirm step) or nudge them. Lock-screen
pushes never name a medicine or a person. Built with React Native + Expo, so design only what is
practical there.

## Direction (revised after stage 1, from the owner's feedback)
**Sleek: halfway between pure minimalism and the first Today design.** That first design was
liked, but felt heavy. Calm and confident, not clinical, not childish.

- **Blue theme** replaces green and amber. Suggested starting points, adjust for contrast:
  primary `#2B59C3`, ink `#16213A`, muted ink `#56617A`, canvas `#F7F9FD`, surface `#FFFFFF`,
  blue tint `#E8EEFC`. Status colours stay semantic (green taken, amber pending, red missed,
  lavender skipped), used sparingly.
- Fewer boxes and borders: more white space, hairline dividers or one grouped surface per
  time of day instead of a bordered card per dose. Softer corners, little or no shadow.
- One strong element per screen (the next-up card). Smaller, quieter status marks: icon + word,
  without a filled pill on every row. No redundant "Pending" on the next-up card.
- **A missed dose must stand out**: a compact alert near the top with **Nudge**, and a mark
  under that person's avatar. The family strip scrolls sideways for larger families.
- Medicine names and actions 18sp or more; secondary details may be 16sp. Targets 48dp or
  more, text contrast 4.5:1 or more, survives 1.3x font size. Status is never colour alone.
- No rewards, pets or broken-streak warnings. Frame size 412 x 915. Made-up data only.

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
