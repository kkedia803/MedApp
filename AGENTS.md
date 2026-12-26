# MedApp

Instructions for coding agents (Codex reads this file; Claude Code reads it via
`CLAUDE.md`). Keep it short, true and current. Global rules for how Claude Code
and Codex work together live in the agent kit and apply on top of this file.

## Overview
MedApp is an Android medicine tracker for families and small groups. Members of a group
add their own medicines (or add them for another member), get reminders, see whether the
others took theirs today, and nudge anyone who hasn't by push notification or WhatsApp.
See `docs/PLAN.md` for scope, data model and decisions.

## Stack
- App: TypeScript, React Native 0.88 + Expo SDK 58, Expo Router. Android only.
- Backend: Supabase (Postgres, Auth, RLS, Realtime, Edge Functions, pg_cron), run locally
  with the `supabase` CLI from devDependencies (needs Docker).
- Tests: Jest (`jest-expo`) + React Native Testing Library; pgTAP for the database.
- Hosting: Supabase cloud projects (dev and prod); APKs and over-the-air updates through EAS (docs/SETUP.md, "Release build and updates").

## Commands
Run these from the repo root. Only list commands that have been verified to work.
- Install: `npm ci`
- Dev server: `npm start` (Metro)
- Build and run on the Android emulator: `npm run android` (needs `ANDROID_HOME=~/Library/Android/sdk` and `JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"`)
- Test: `npm test`
- Lint: `npm run lint`
- Type-check: `npm run typecheck`
- After changing `app.json` or native dependencies, run `npx expo prebuild --platform android` before `npm run android`: a stale `android/` folder silently drops new permissions.
- Check the Android bundle builds: `npx expo export --platform android` (writes `dist/`, git-ignored)
- Check Expo dependency versions: `npx expo-doctor`
- Local Supabase: `npm run db:start`, `npm run db:stop`
- Reset local database (re-applies migrations): `npm run db:reset`
- Database tests (Supabase must be running): `npm run db:test`
- Regenerate `src/lib/database.types.ts` after a migration (Supabase must be running): `npm run db:types`

Add packages with `npx expo install <name>` so versions match the Expo SDK.

First-time setup: copy `.env.example` to `.env`, run `npm run db:start`, then put the
publishable key from `npx supabase status` into `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

## Structure
- `app/`: Expo Router routes only; keep screens thin.
- `src/features/<feature>/`: feature code (screens, hooks, data access).
- `src/components/`: shared UI components.
- `src/lib/`: shared clients and utilities (`config.ts`, `supabase.ts`).
- `index.ts`: app entry. Loads the reminder background tasks before the router, so a
  notification action works while the app is closed. `jest.setup.js` mocks the native
  notification libraries.
- `src/theme/`: design tokens (task #2, see `docs/DESIGN.md`).
- `assets/`: app icon and splash images.
- `supabase/`: `config.jsonc`, migrations, Edge Functions; `supabase/tests/` holds pgTAP tests.
  `supabase/functions/medicine-photo/` stores medicine photos in a private Supabase Storage bucket
  (docs/SETUP.md, "Medicine photos"); its logic is in `handler.ts` and tested with Jest.

## Conventions
- TypeScript strict; no `any` without a reason.
- Functional components and hooks only.
- File names in kebab-case (`home-screen.tsx`); components in PascalCase.
- Import from `src/` with the `@/` alias (`@/lib/supabase`).
- Tests sit next to the code or in a `__tests__/` folder (never under `app/`, which is routes).
  With React Native Testing Library, `await render(...)`.
- Read environment variables only in `src/lib/config.ts`.
- New tables and functions get no app access by default: enable RLS, grant only the needed
  operations and columns to `authenticated`, `revoke ... from public` on each function, and
  update `supabase/tests/01_privileges.test.sql`. Server-only helpers go in the `private` schema.
- On the Android emulator or a phone, `127.0.0.1` is the device itself: forward the port with
  `adb reverse tcp:54321 tcp:54321` (not yet verified here).

## Project rules
- Never commit secrets or `.env` files; read config from environment variables.
- Never put real personal data in code, fixtures, logs or prompts; use made-up test data.
- Every new feature or bug fix comes with a test.

## Workflow
- Plan: `docs/PLAN.md`. Tasks and owners: `docs/TASKS.md`. Latest state: `docs/HANDOFF.md`.
- One task per branch (`claude/<task>` or `codex/<task>`); the other agent reviews before merge.
