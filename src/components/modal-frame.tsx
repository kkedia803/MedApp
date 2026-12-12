import { type ReactNode, useEffect, useRef } from 'react';
import { AccessibilityInfo, type HostInstance } from 'react-native';

import { Button } from './button';
import { Screen } from './screen';
import { Title } from './title';

// Android ignores focus requests while the screen is still sliding in.
const FOCUS_DELAY_MS = 500;

type Props = { title: string; onClose: () => void; children: ReactNode };

/** A modal page: Close, then a heading that the screen reader starts on. */
export function ModalFrame({ title, onClose, children }: Props) {
  const heading = useRef<HostInstance>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
    }, FOCUS_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Screen>
      <Button label="Close" variant="secondary" onPress={onClose} />
      <Title ref={heading}>{title}</Title>
      {children}
    </Screen>
  );
}
