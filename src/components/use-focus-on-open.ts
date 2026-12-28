import { useEffect, useRef } from 'react';
import { AccessibilityInfo, type HostInstance } from 'react-native';

// Android ignores focus requests while the screen is still sliding in.
const FOCUS_DELAY_MS = 500;

/** For the heading of a page or panel that has just opened: the screen reader starts there. */
export function useFocusOnOpen() {
  const heading = useRef<HostInstance>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
    }, FOCUS_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return heading;
}
