'use no memo';

// Drawn by Android, not by React Native: only the widget library's own parts work here.

import { FlexWidget, TextWidget } from 'react-native-android-widget';

import { getTheme } from '@/theme';

import type { WidgetView } from './view';

export const WIDGET_NAME = 'NextDose';

function Card({ view, mode }: { view: WidgetView; mode: 'light' | 'dark' }) {
  const { colors, radii, spacing } = getTheme(mode);
  const [main, ...rest] = view.lines;

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={[view.heading, ...view.lines].join(', ')}
      style={{
        width: 'match_parent',
        height: 'match_parent',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: spacing.md,
        borderRadius: radii.card,
        backgroundColor: colors.surface,
      }}>
      <TextWidget text={view.heading} maxLines={1} style={{ fontSize: 13, fontWeight: '700', color: colors.accent }} />
      <TextWidget
        text={main}
        maxLines={2}
        truncate="END"
        style={{ fontSize: rest.length ? 24 : 15, fontWeight: '700', color: colors.text }}
      />
      {rest.map((line, index) => (
        <TextWidget
          key={index}
          text={line}
          maxLines={1}
          truncate="END"
          style={{ fontSize: 13, color: colors.mutedText }}
        />
      ))}
    </FlexWidget>
  );
}

export const drawNextDose = (view: WidgetView) => ({
  light: <Card view={view} mode="light" />,
  dark: <Card view={view} mode="dark" />,
});
