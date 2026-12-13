# MedApp UI/UX research (13 December 2026)

## How this was done
Web research, plus a look at the store screenshots of Medisafe, MyTherapy, Finch and Gentler
Streak, plus a read of MedApp's code and design notes. Limits: store screenshots are marketing
images, the apps were not installed or walked through, and formal evidence on medicine-app UI is
thin. Treat the recommendations as informed judgement, to be checked with your family.

## What MedApp's family needs from the screen
1. "What do I take now?" answered without reading or tapping around.
2. "Is Mum fine today?" answered in one glance.
3. Recording a dose in one tap, for someone who may be 70 and not patient with phones.
4. Nudging without it feeling like an accusation.

## Apps looked at

| App | What it does well | What to avoid |
|---|---|---|
| **MyTherapy** | A calm "Today" list grouped by time, with a week strip on top; one round check target per item; "Confirm all" for a time slot; family members shown as small name tags; streak calendar in a sheet | Person is only a small corner tag, easy to miss; many trackers (symptoms, mood, measurements) dilute the medicine job; reviews mention ads |
| **Medisafe** | Pill shape and colour pictures; large Take / Skip / Snooze actions; "Medfriend" caregiver invite; weekly adherence report | Dense, many features; dated blue chrome; reviews and guides complain about paywall limits |
| **Finch** | Warm, encouraging tone; celebrates progress "not perfection"; friends can send small support messages | A pet and rewards suit habit-building, not an elderly parent's blood-pressure tablet; long onboarding |
| **Gentler Streak** | Apple Design Award; one plain-language verdict at the top ("today feels great"); rest and breaks never counted as failure | iOS and watch centred; charts are more than we need |
| **Apple Health Medications** (reviews only) | Choose shape and colour so a medicine is recognised without reading; few taps to log | Long setup pages; reviewers found scrolling to "Next" irritating |

## What the evidence says
- A review of 40 studies of people over 60 found **simplify** and **bigger, well-spaced touch
  targets** the most important guidelines ([review](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10557006/)).
- Android asks for 48dp targets, 4.5:1 text contrast and scalable text
  ([Android](https://developer.android.com/design/ui/mobile/guides/foundations/accessibility)).
- Google reports that its expressive style helps older users find key actions faster, and that
  removing text labels hurts ([Material research](https://design.google/library/expressive-material-design-google-research)).
  Vendor research, so weigh it accordingly.
- Caregivers carry much of the work of older adults' medicines, so their view is a primary
  screen, not a setting ([JMIR 2020](https://www.jmir.org/2020/6/e18073)).
- Medicine apps mostly rely on fixed timers, while routines ("after breakfast") help memory
  (CHI 2014 review of 229 apps, seen in search summaries only).
- No controlled evidence was found on snooze or lock-screen button design.
- Gentle design keeps encouragement but removes punishment for misses
  ([Gentler Streak](https://developer.apple.com/news/?id=3m0ht22s),
  [Smashing Magazine](https://smashingmagazine.com/2026/07/designing-distressed-users-mental-health-apps-ui/)).

## MedApp today (audit)
Good: large text, clear status badges with icon, word and colour, dark mode, honest wording,
generic lock-screen alerts.

Weak:
- Today is a flat list: no "next dose", no progress, no sense of the time of day.
- Family status needs reading every row; there are no faces, initials or summaries.
- A full-width "View doses" button sits above each person's doses and outranks the doses.
- The bottom tabs show no icons, although the design notes call for them.
- Every screen has the same weight: plain titles, white cards, outlined buttons. No identity.
- Medicines are text only; two similar names are easy to confuse.
- Empty screens say what is missing but do not invite the next step.
- Adding a medicine is one long form.

## Recommendations, in order of value
1. **Today = "Next up" card + timeline.** One large card for the next or overdue dose with a big
   Taken button; the rest grouped into Morning, Afternoon, Evening, Night.
2. **Family strip.** A row of avatars with a ring showing today's progress and one plain line
   ("Mum: 2 of 3 taken"). Tapping opens that person. Replaces "View doses".
3. **One-tap recording with Undo**, keeping the confirm step only for marking someone else's dose.
4. **Medicine appearance**: pick a shape and colour; show it everywhere.
5. **Guided add-medicine** in three short steps: what, when, for whom. Time chips for
   After breakfast, Lunch, Dinner, Bedtime, plus a custom time.
6. **Warm nudge**: ready-made kind messages and a clear "sent" state.
7. **Progress without guilt**: a calm week view; no broken-streak alarms, no pet or points.
8. **A visual identity**: keep the deep green, add a warm accent, rounder cards, icons with
   labels, gentle motion on "Taken".

## Out of scope for this round
Symptom or mood tracking, pill identification by camera, interaction checks, refill stock,
rewards. Hindi or other languages is worth asking your family about.
