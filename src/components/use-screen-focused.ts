import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useState } from 'react';

/** Whether this screen is in front. Loops stop, and it says nothing, while it is not. */
export function useScreenFocused(): boolean {
  const navigation = useNavigation();
  // A screen may be opened already covered, under a sheet.
  const [focused, setFocused] = useState(() => navigation.isFocused());

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  return focused;
}
