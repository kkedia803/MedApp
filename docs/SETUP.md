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
