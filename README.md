# MedApp

<img src="assets/images/icon.png" alt="MedApp icon" width="88">

MedApp is an Android medicine tracker for families and small groups. Set up a shared schedule, see which doses have been recorded, and nudge a family member when a dose needs attention.

## What it does

- Create a private group and invite family members by link or code.
- Schedule medicines for yourself, or for someone who lets you edit theirs. Use **Taken** or **Snooze** from a reminder on your phone.
- See taken, skipped, and missed doses across the group, with live updates and dose history.
- Send an app nudge or open a WhatsApp draft. Pushes say **Missed dose** or **Dose nudge** and keep medicine names, dose details, and people's names inside the app.

Group members can see the medicines shared within their group. MedApp uses Supabase row-level security to restrict access across groups. On-device reminders can include the medicine name and scheduled time.

## Run locally

You'll need Node.js and npm, Docker, and Android Studio with an emulator that supports Google Play.

1. From the repository root, install dependencies and create a local configuration file.

   ```sh
   npm ci
   cp .env.example .env
   ```

2. Follow the [setup guide](docs/SETUP.md) to configure Google sign-in and the Android Firebase file. Use your own development credentials.
3. With Docker running, start Supabase and copy its local publishable key into `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env`.

   ```sh
   npm run db:start
   npx supabase status
   ```

4. Start the emulator. With `ANDROID_HOME` and `JAVA_HOME` configured, forward the Supabase port and run the Android app.

   ```sh
   adb reverse tcp:54321 tcp:54321
   npm run android
   ```

Use a test group and sample medicines to try reminders and nudges. The setup guide also covers [push delivery](docs/SETUP.md#setup-push-notifications) and [signed Android builds](docs/SETUP.md#release-build-and-updates).

## Development

The app uses TypeScript, React Native, and Expo Router. Supabase provides authentication, Postgres, realtime updates, scheduled jobs, and Edge Functions. Expo and Firebase deliver remote push notifications.

| Directory | What it contains |
| --- | --- |
| `app/` | Expo Router screens and navigation |
| `src/features/` | App features, data access, and tests |
| `supabase/` | Database migrations, Edge Functions, and pgTAP tests |

```sh
npm test
npm run lint
npm run typecheck
npm run db:test
```

Run the database tests with local Supabase running. See the [project plan](docs/PLAN.md) for scope and [task list](docs/TASKS.md) for open work.

## Feedback

For product feedback or bug reports, use [GitHub Issues](https://github.com/kkedia803/MedApp/issues). Include the app version, Android version, and steps to reproduce with sample data. Keep medicine details, prescription photos, and private invite codes out of public reports.
