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

The steps above set up **development only**. Production gets its own Google Cloud project,
because the debug key is the same in every React Native project: anything that trusts it can
be imitated. Never add the debug SHA-1 to the production project, and never reuse a client ID
or secret between development and production.

| Environment | Google Cloud project | Web client (ID and secret) | Android client's signing key | Where the values go |
|---|---|---|---|---|
| Local Supabase | `MedApp` | `MedApp Web` | debug | `.env` |
| `medapp-dev` (cloud) | `MedApp` | the same `MedApp Web` | debug | `medapp-dev` dashboard; app values in the development build's environment |
| `medapp-prod` (cloud) | `MedApp Prod` | its own `MedApp Prod Web` | **release only** | `medapp-prod` dashboard; app values in the release build's environment |

In each cloud Supabase project: **Authentication → Sign In / Providers → Google**, enable it
and enter that row's Web client ID and secret. Turn the **Email** provider off.

### Production (needs the release key, task #15)

1. Create a second Google Cloud project, `MedApp Prod`, and repeat steps 1–3 there. On
   **Audience**, choose **Publish app**.
2. Create a **Web application** client, `MedApp Prod Web`.
3. Create one **Android** client with package `com.kkedia.medapp` and the SHA-1 of the release
   key (`eas credentials` shows it once task #15 has created the key). Add no other key.
4. Enter the production Web client ID and secret in the `medapp-prod` dashboard. Give the
   release build the `medapp-prod` URL and publishable key, and the production Web client ID
   as `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. The secret never goes into the app, and production
   values do not go into your local `.env`.

`npm run android` and any other build signed with the debug key must not use production
values, and an APK signed with the debug key must never be shared.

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

## Cloud (`medapp-dev`, and later `medapp-prod` with a different secret)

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

## Check that it works

Use two phones or emulators with Google Play, signed in as two members of one group. Leave one
member's dose unrecorded: the other gets "Open MedApp to see an update." 45–50 minutes after it
was due. In Studio:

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
