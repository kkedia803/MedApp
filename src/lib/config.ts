// The only place that reads environment variables. Expo inlines EXPO_PUBLIC_*
// values at build time, so each one must be referenced literally.
export const config = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabasePublishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
  // Empty until the OAuth client exists (docs/SETUP.md); the sign-in screen says so.
  googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '',
  // For push tokens. app.json has it too, which is used when this is empty.
  easProjectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID ?? '',
};
