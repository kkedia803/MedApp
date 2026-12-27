'use no memo';

// Drawn by Android, not by React Native: only the widget library's own parts work here.

import { FlexWidget, TextWidget } from 'react-native-android-widget';

import { getTheme } from '@/theme';
import { skies } from '@/theme/sky';

import type { WidgetView } from './view';

export const WIDGET_NAME = 'NextDose';

function Card({ view, mode }: { view: WidgetView; mode: 'light' | 'dark' }) {
  const { spacing } = getTheme(mode);
  // The day sky, which keeps its own ink whatever the hour the widget is drawn.
  const sky = skies[mode].day;
  const ink = sky.ink === 'white' ? '#ffffff' : '#17143a';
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
        borderRadius: 28,
        backgroundGradient: {
          from: sky.gradient[0] as `#${string}`,
          to: sky.gradient[sky.gradient.length - 1] as `#${string}`,
          orientation: 'TOP_BOTTOM',
        },
      }}>
      <TextWidget text={view.heading} maxLines={2} style={{ fontSize: 13, fontWeight: '700', color: ink }} />
      <TextWidget
        text={main}
        maxLines={2}
        truncate="END"
        style={{ fontSize: rest.length ? 24 : 15, fontWeight: '700', color: ink }}
      />
      {rest.map((line, index) => (
        <TextWidget
          key={index}
          text={line}
          maxLines={1}
          truncate="END"
          style={{ fontSize: 13, color: ink }}
        />
      ))}
    </FlexWidget>
  );
}

export const drawNextDose = (view: WidgetView) => ({
  light: <Card view={view} mode="light" />,
  dark: <Card view={view} mode="dark" />,
});
