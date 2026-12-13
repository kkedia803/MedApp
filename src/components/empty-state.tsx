import type { AndroidSymbol } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Image, StyleSheet } from 'react-native';

import { useTheme } from '@/theme/use-theme';

import { Float, Rise } from './motion';
import { Message } from './message';
import { Orb } from './orb';
import { Title } from './title';

type Props = {
  title: string;
  accent?: string;
  message: string;
  /** The pill box, or a coral orb with this icon. */
  art?: 'box' | AndroidSymbol;
  tone?: 'muted' | 'error';
  children?: ReactNode;
};

/** A page with nothing to list: a picture, what is going on, and what to do. */
export function EmptyState({ title, accent, message, art, tone = 'muted', children }: Props) {
  const { spacing } = useTheme();

  return (
    <Rise style={{ gap: spacing.md, alignItems: 'stretch' }}>
      {art === 'box' && (
        <Float style={styles.center}>
          <Image source={require('../../assets/art/hero.png')} style={styles.box} />
        </Float>
      )}
      {art && art !== 'box' && <Orb icon={art} tone="coral" size={150} />}
      <Title size="heading" accent={accent} style={styles.text}>
        {title}
      </Title>
      <Message tone={tone} style={styles.text}>
        {message}
      </Message>
      {children}
    </Rise>
  );
}

const styles = StyleSheet.create({
  center: { alignSelf: 'center' },
  box: { width: 240, height: 240 },
  text: { textAlign: 'center' },
});
