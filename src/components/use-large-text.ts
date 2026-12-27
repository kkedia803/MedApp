import { useWindowDimensions, type ViewStyle } from 'react-native';

/** Above this the phone's text is large enough that things no longer fit side by side. */
export const LARGE_TEXT = 1.3;

export const useLargeText = () => useWindowDimensions().fontScale > LARGE_TEXT;

/**
 * For a row of words with something after them: with large text the thing after
 * moves to its own line, and the words keep at least `share` of the row.
 */
export function useSideBySide(share: '70%' | '80%' | '100%' = '70%') {
  const large = useLargeText();
  const row: ViewStyle | undefined = large ? { flexWrap: 'wrap' } : undefined;
  const words: ViewStyle | undefined = large ? { minWidth: share } : undefined;
  return { row, words };
}
