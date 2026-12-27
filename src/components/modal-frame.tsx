import { type ReactNode, useEffect, useRef } from 'react';
import { AccessibilityInfo, type HostInstance, StyleSheet, View } from 'react-native';

import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { IconButton } from './icon-button';
import { Message } from './message';
import { Screen } from './screen';
import { Title } from './title';

// Android ignores focus requests while the screen is still sliding in.
const FOCUS_DELAY_MS = 500;

type Props = {
  title: string;
  accent?: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Shown above a centred title, for a person or a picture. */
  portrait?: ReactNode;
};

/** A modal page: a back button, then a heading that the screen reader starts on. */
export function ModalFrame({ title, accent, subtitle, onClose, children, footer, portrait }: Props) {
  const t = useStrings();
  const { spacing } = useTheme();
  const heading = useRef<HostInstance>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
    }, FOCUS_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Screen footer={footer}>
      <View style={[styles.header, { gap: spacing.md }]}>
        <IconButton icon="arrow_back" label={t.common.close} onPress={onClose} />
        {!portrait && (
          <View style={styles.titles}>
            <Title ref={heading} size="heading" accent={accent}>
              {title}
            </Title>
            {subtitle && <Message tone="muted">{subtitle}</Message>}
          </View>
        )}
      </View>
      {portrait && (
        <View style={[styles.portrait, { gap: spacing.sm }]}>
          {portrait}
          <Title ref={heading} size="heading" accent={accent}>
            {title}
          </Title>
          {subtitle && <Message tone="muted">{subtitle}</Message>}
        </View>
      )}
      {children}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  titles: { flex: 1 },
  portrait: { alignItems: 'center' },
});
