import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

/** Whether this screen is in front. Loops stop, and it says nothing, while it is not. */
export function useScreenFocused(): boolean {
  const [focused, setFocused] = useState(true);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  return focused;
}
