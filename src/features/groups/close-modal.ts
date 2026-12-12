import { type Href, router } from 'expo-router';

/** A modal opened straight from a link has nothing behind it. */
export function closeModal(fallback: Href = '/group') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
