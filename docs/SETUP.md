# Setup: Google sign-in

MedApp has one sign-in method, Google. It needs two OAuth clients in Google Cloud: a **Web**
one (Supabase checks tokens against it) and an **Android** one (tells Google which app and
signing key may ask). Both are free. Run commands from the repo root.

## Google Cloud

1. Open <https://console.cloud.google.com/>, open the project picker at the top, choose
   **New project**, name it `MedApp` and select it.
2. Open **Google Auth Platform** (menu → APIs & Services → OAuth consent screen) and choose
   **Get started**. App name `MedApp`, your email as support email, audience **External**,
   your email as contact. Accept the policy and choose **Create**.
3. You do not need to add test users or publish the app: it asks only for name, email and
   profile, which Google allows for any account while the app is in testing. Do not add scopes.
4. Open **Clients** → **Create client**. Type **Web application**, name `MedApp Web`. Leave
   origins and redirect URIs empty and choose **Create**.
5. Copy the **Client ID** and **Client secret** now. Google shows the secret only once (if you
   lose it, add a new secret to the same client).
6. Get the SHA-1 of the key that `npm run android` signs with. It is
   `android/app/debug.keystore` inside this project, **not** `~/.android/debug.keystore`. If
   there is no `android/` folder yet, create it first with
   `npx expo prebuild --platform android`.

   ```sh
   "/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/keytool" -list -v \
     -keystore android/app/debug.keystore -alias androiddebugkey \
     -storepass android -keypass android | grep SHA1
   ```

7. Back in **Clients** → **Create client**. Type **Android**, name `MedApp Android (debug)`,
   package name `com.kkedia.medapp`, and paste the SHA-1. Choose **Create**. You do not copy
   anything from this client into the project.

## Project

8. Fill in `.env` (copy `.env.example` if you have none). Never commit it.

   | Variable | Value |
   |---|---|
   | `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | the **Web** client ID (step 5) |
   | `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` | the same Web client ID |
   | `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` | the Web client secret (step 5) |

   `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` must be set too (see
   "First-time setup" in `AGENTS.md`).

9. Restart Supabase so it reads the new values:

   ```sh
   npm run db:stop && npm run db:start
   ```

## Try it on the emulator

10. Start the emulator, then in Android **Settings → Passwords & accounts → Add account** add a
    Google account. The emulator image must include Google APIs or Google Play.
11. Build and install. A rebuild is needed once because Google sign-in is native code; after
    changing `.env`, restart Metro with `npx expo start --clear`.

    ```sh
    export ANDROID_HOME=~/Library/Android/sdk
    export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
    npm run android
    ```

12. Let the emulator reach Supabase on this computer (repeat after restarting the emulator):

    ```sh
    ~/Library/Android/sdk/platform-tools/adb reverse tcp:54321 tcp:54321
    ```

13. Press **Continue with Google**. A new account goes to **Your profile**; after saving you
    see the home screen. Check the row in Studio (<http://127.0.0.1:54323>) → `profiles`.

## If sign-in fails

In a development build the Metro terminal prints `Google sign-in failed:` with a code.

- `10` (`DEVELOPER_ERROR`): the Android client's package name or SHA-1 does not match, or
  `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` is not the Web client ID. New clients can take a few
  minutes to work.
- A message about the audience or provider: step 8 or 9 was missed.
- A network error: run step 12 again.

## Environments and credentials

One Google Cloud project, `MedApp`, serves production (the free project limit rules out a
second one). The debug signing key is the same in every React Native project, so anything that
trusts it can be imitated: **delete the `MedApp Android (debug)` client** once production is set
up. After that, a build signed with the debug key can no longer sign in with Google. A phone or
emulator that is already signed in to local Supabase stays signed in.

| Environment | Web client (ID and secret) | Android client's signing key | Where the values go |
|---|---|---|---|
| Local Supabase | `MedApp Web` | none (see above) | `.env` |
| `medapp-prod` (cloud) | its own `MedApp Prod Web` | **release only** | `medapp-prod` dashboard; app values in the release build's environment |

### Production (needs the release key, task #15)

1. In the `MedApp` Google Cloud project, on **Audience**, leave the app in **Testing** and add
   each family member's Google address under **Test users** (up to 100). Publishing instead
   would ask for a home page and privacy links.
2. Create a **Web application** client, `MedApp Prod Web`.
3. Create an **Android** client, `MedApp Android (release)`, with package `com.kkedia.medapp`
   and the SHA-1 of the release key (`eas credentials` shows it).
4. Delete `MedApp Android (debug)`.
5. In the `medapp-prod` dashboard, **Authentication → Sign In / Providers**: enable **Google**
   with the `MedApp Prod Web` client ID and secret, and turn **Email** off.
6. Give the release build the `medapp-prod` URL and publishable key, and the production Web
   client ID as `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. The secret never goes into the app, and
   production values do not go into your local `.env`.

An APK signed with the debug key must never be shared.

## Release build and updates

The `production` profile in `eas.json` builds an APK to share by link. Its settings are EAS
environment variables of the `production` environment (`npx eas-cli env:list production`):
the four `EXPO_PUBLIC_*` values and `GOOGLE_SERVICES_JSON` (a secret file).

```sh
npx eas-cli build --platform android --profile production
```

A fix that changes only TypeScript or assets reaches installed apps without a new APK. Phones
download it on the next start and use it on the start after that:

```sh
npx eas-cli update --channel production --environment production --message "What changed"
```

A change to native code (a new native package, `app.json`, permissions) needs a higher
`version` in `app.json` and a new APK. The version also decides which APKs an update reaches.

## Releasing one medicine, many groups

One migration (`20261229000001_care_permissions.sql`), then the app. **The migration must be applied
first:** the new app asks for tables and columns that do not exist before it, and would load
nothing. The installed 1.2.0, 1.4.0 and 1.5.0 apps keep working after it. No function needs
redeploying and no secret changes. (If `send-push` was never redeployed for 1.4.0, do that too.)

1. Back up `medapp-prod` first; the free plan has no point-in-time restore. The files hold health
   data: keep them off the repository and shared drives, and delete them once the release is settled.

   ```sh
   npx supabase db dump --remote -f medapp-schema.sql
   npx supabase db dump --remote --data-only -f medapp-data.sql
   ```

2. Check what will run, then apply it. It should list only the migrations not yet there.

   ```sh
   npx supabase db push --remote --dry-run
   npx supabase db push --remote
   ```

3. Open the app as it is on two phones: nothing visible should have changed.
4. Publish the app to 1.5.0 phones. It is TypeScript only and `version` is still `1.5.0`. Publish
   from a copy with no local `.env`:

   ```sh
   npx eas-cli update --channel production --environment production --message "One medicine, many groups"
   ```

5. Phones on 1.2.0 or 1.4.0 do not get updates for 1.5.0. Build an APK from the same code and install
   it over the old app (do not uninstall):

   ```sh
   npx eas-cli build --platform android --profile production
   ```

6. Update every phone within a few days. See who has not (level 1 is an older app):

   ```sql
   select p.display_name, t.app_level, t.updated_at
   from public.push_tokens t join public.profiles p on p.id = t.user_id order by 2, 1;
   ```

Until a phone is updated it shows some wrong words: "Leave group" and "Remove" still say medicines
are deleted (they are kept, and keep reminding), and someone who switched sharing off looks like
"No doses today". Tell the family before they leave a group on an old phone.

After updating: people in two or more groups choose which see their medicines (Family asks), and
anyone with the same medicine typed twice is asked on My medicines which to keep. Doing that once
phones are updated avoids an older app losing sight of the stopped copy.

**Rollback.** The app can be rolled back on its own: republish the previous update
(`npx eas-cli update:republish`). The older app works against the new database. Rolling back the
database is not needed for that, and fixing forward is better. If the server rules must change back,
write a new migration; never restore the old keys (leaving would delete medicines again) or the old
policies as they were: medicines with no group must stay readable by their owner, and a group
switched off must not see them again. An older APK cannot be installed over a newer one.

## The second Daylight pass, as an update

The changes of 2026-12-28 (three-item bar, quicker motion, dimmed sky, the other person's card) are
TypeScript only: no native package, `app.json` or permission change, and `version` is still `1.5.0`.
`runtimeVersion` follows the version (`"policy": "appVersion"`), so phones that have the **1.5.0 APK** can
take them over the air. 1.4.0 and older phones are not reached. Publish only from a copy with no local
`.env`, after checking what would be in it:

```sh
npx eas-cli update --channel production --environment production --message "Quicker, clearer Daylight"
```

## Releasing 1.5.0

1.5.0 is the Daylight redesign. It adds `react-native-reanimated` and `react-native-worklets`,
which are native code, so **it needs a new APK and must not be published as an update to 1.4.0
phones** (they would not start). No migration, function or secret changes: it uses the server as
1.4.0 does, so release 1.4.0's server steps first if they are not done.

```sh
npx eas-cli build --platform android --profile production
```

Install the APK over the old app on each phone. Then check on a real phone, ideally a cheap one:
animation smoothness, the swipe up to My medicines and the drag to close it, the flying pill after
Taken, TalkBack, the largest font size, Hindi, "Remove animations" and the widget.

## Releasing 1.4.0

In this order, because 1.4.0 needs the new columns and functions, while 1.2.0 keeps working with
them. Migrations `20261226000001_repeat_kinds.sql` and `20261226000002_push_language.sql`; no new
secrets.

```sh
npx supabase db push
```

```sh
npx supabase functions deploy send-push
```

```sh
npx eas-cli build --platform android --profile production
```

Install the APK over the old app on each phone. Do not publish this code as an update to 1.2.0:
the widget is native code.

# Setup: push notifications

The server marks a dose **missed** 30 minutes after it is due, and 15 minutes later (time for
a phone that was offline to send its Taken) alerts the rest of the group. It also sends a
silent push to a phone when someone else records its owner's dose or changes their medicines, at
most one a minute to each phone (a change within that minute is sent when it ends).

The path: database (pg_cron and triggers) → Edge Function `send-push` → Expo → Firebase →
phone. The function accepts only calls that carry a shared secret, which the database and the
function both hold. Nothing here goes into git.

## Once: Firebase and Expo

1. The Firebase project's `google-services.json` (package `com.kkedia.medapp`) is in the
   project root. Git ignores it.
2. Give Expo the Firebase key: in Firebase **Project settings → Service accounts → Generate
   new private key**, then run `npx eas-cli credentials` → **Android** → **Google Service
   Account** → set up the key for **Push Notifications (FCM V1)** and upload that file.
   Delete your copy afterwards; never put it in the project.
3. `.env` has `EXPO_PUBLIC_EAS_PROJECT_ID` (the ID also in `app.json`).

## Local development

4. The function's secret:

   ```sh
   cp supabase/functions/.env.example supabase/functions/.env
   openssl rand -hex 32    # paste it after PUSH_FUNCTION_SECRET=
   ```

5. Apply the migration and restart, so that the stack loads the function and its secret.
   `db:stop` keeps your data; **do not use `db:reset`**.

   ```sh
   npx supabase migration up
   npm run db:stop && npm run db:start
   ```

6. Tell the database where the function is. In Studio (<http://127.0.0.1:54323>) → **SQL
   Editor**, with the same secret as in step 4:

   ```sql
   select vault.create_secret('http://supabase_kong_medapp:8000/functions/v1/send-push',
     'push_function_url');
   select vault.create_secret('<the secret>', 'push_function_secret');
   ```

   The address is the one inside Docker, not `127.0.0.1`. Until both exist, nothing is sent.
   To change one later: `select vault.update_secret(id, '<new value>') from vault.secrets
   where name = 'push_function_secret';`

7. Rebuild the app (`google-services.json` is part of the native build):

   ```sh
   npx expo prebuild --platform android
   npm run android
   ```

## Cloud (`medapp-prod`)

After `supabase link`, delete `supabase/.temp/*-version` and `supabase/.temp/storage-migration`
before the next `npm run db:start`: they pin the local stack to the cloud project's versions,
and one of those images may not exist.

8. ```sh
   npx supabase link --project-ref <project ref>
   npx supabase db push
   npx supabase functions deploy send-push
   npx supabase secrets set PUSH_FUNCTION_SECRET=<a new openssl rand -hex 32>
   ```

9. In the dashboard's **SQL Editor**, the two `vault.create_secret` calls of step 6, with
   `https://<project ref>.supabase.co/functions/v1/send-push` and that secret.
10. **Enhanced push security** (recommended; a dashboard switch, so only you can turn it on).
    Without it, anyone who learns a phone's push token can send it notifications. With it, Expo
    refuses a push that carries no access token from your account. Do it in this order, or
    pushes are refused in between:

    1. At <https://expo.dev/settings/access-tokens>, create an access token.
    2. Give it to the function: `npx supabase secrets set EXPO_ACCESS_TOKEN=<token>`, and
       locally the line `EXPO_ACCESS_TOKEN=<token>` in `supabase/functions/.env`, then
       `npm run db:stop && npm run db:start`. Do this for every project that sends pushes.
    3. On the same page, turn on **Enhanced push security**.

    If `push_outbox` then stops emptying and the function's log shows `send failed: Expo
    answered 401` (or another error status, or `push refused: UNAUTHORIZED`), check the token.

For EAS Build (task #15): the build needs `google-services.json` as a file environment
variable, because git ignores it.

## Medicine photos

Photos of a medicine pack live in a **private** Supabase Storage bucket, `medicine-photos`, which
the migration creates (private, JPEG only, 1 MB a file). The app cannot reach it: the Edge
Function `medicine-photo` checks that the person can see the medicine (and the database that they may
edit it), stores the file, and
hands out links that stop working after an hour. Why not Cloudflare R2 or Cloudinary:
docs/PLAN.md, "Medicine photo, expiry and stock". No account, card or storage key is needed. The
free plan holds about 1 GB.

On `medapp-prod`, **before installing APK 1.2.0**:

1. Push the migrations (the new columns and the bucket).
2. Make a shared secret (it lets the database ask the function to delete old files) and deploy:

   ```sh
   npx supabase secrets set PHOTO_FUNCTION_SECRET=<a new openssl rand -hex 32>
   npx supabase functions deploy medicine-photo
   ```

3. In the dashboard's **SQL Editor**:

   ```sql
   select vault.create_secret('https://<project ref>.supabase.co/functions/v1/medicine-photo',
     'photo_function_url');
   select vault.create_secret('<the same PHOTO_FUNCTION_SECRET>', 'photo_function_secret');
   ```

   Every 10 minutes the database then deletes files that were replaced, removed, or left behind
   by a deleted medicine or account.
4. Check it: add a photo to a medicine in the app; it shows in the list. Remove it; within about
   ten minutes the file is gone from **Storage > medicine-photos**.

**Locally,** put a made-up `PHOTO_FUNCTION_SECRET` (at least 32 characters) in
`supabase/functions/.env` (git-ignored), then:

```sh
npx supabase functions serve medicine-photo --env-file supabase/functions/.env --no-verify-jwt
```

## Check that it works

Use two phones or emulators with Google Play, signed in as two members of one group. Leave one
member's dose unrecorded. About 45–50 minutes after it was due, the other member gets a
**Missed dose** alert saying “A dose in your group was marked missed.” In Studio:

```sql
select user_id, updated_at from public.push_tokens;          -- one per signed-in phone
select kind, attempts, created_at from private.push_outbox;  -- empty once sent
select status_code, content, error_msg from net._http_response order by created desc limit 5;
```

- No row in `push_tokens`: the app was not rebuilt, or there is no Google Play on the device.
  The Metro terminal shows `Push registration failed:`.
- `401` from the function: the two secrets differ, or the secret is under 32 characters.
- `404`: the function is not loaded (step 5) or not deployed (step 8).
- `push refused: InvalidCredentials` in the function's log (locally
  `docker logs supabase_edge_runtime_medapp`), or pushes accepted but never arriving: redo
  step 2.
