import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { IconButton } from './icon-button';
import { Message } from './message';
import { Screen } from './screen';
import { Title } from './title';
import { useFocusOnOpen } from './use-focus-on-open';

type Props = {
  title: string;
  accent?: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Shown above a centred title, for a person or a picture. */
  portrait?: ReactNode;
  /** Shown between the back button and the title, such as the steps of a form. */
  top?: ReactNode;
  /** A flat page, for managing people and settings. */
  calm?: boolean;
};

/** A modal page: a back button, then a heading that the screen reader starts on. */
export function ModalFrame(props: Props) {
  const { title, accent, subtitle, onClose, children, footer, portrait, top, calm } = props;
  const t = useStrings();
  const { spacing } = useTheme();
  const heading = useFocusOnOpen();

  return (
    <Screen footer={footer} sun={!top} plain={calm}>
      <View style={[styles.header, { gap: spacing.md }]}>
        <IconButton icon="arrow_back" label={t.common.close} onPress={onClose} />
      </View>
      {top}
      {!portrait && (
        <View style={styles.titles}>
          <Title ref={heading} size="heading" accent={accent}>
            {title}
          </Title>
          {subtitle && <Message tone="muted">{subtitle}</Message>}
        </View>
      )}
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
  titles: { maxWidth: '82%' },
  portrait: { alignItems: 'center' },
});
