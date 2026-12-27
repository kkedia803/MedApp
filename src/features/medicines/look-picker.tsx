import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useStrings } from '@/i18n';
import { PillArt } from '@/components/pill-art';
import { useTheme } from '@/theme/use-theme';

import { COLOURS, type Look, SHAPES, SWATCHES } from './look';

type Props = { value: Look; onChange: (changes: Look) => void; disabled: boolean };

/** Picking what a medicine looks like: a shape, then its colour. */
export function LookPicker({ value, onChange, disabled }: Props) {
  const t = useStrings();
  const { colors, typography, spacing, radii, minTouchTarget } = useTheme();

  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={[typography.section, { color: colors.text }]}>
        {t.look.heading}
      </Text>
      <View style={[styles.row, { gap: spacing.sm }]}>
        {SHAPES.map((shape) => {
          const checked = value.shape === shape;
          return (
            <Pressable
              key={shape}
              accessibilityRole="radio"
              accessibilityLabel={t.look.shapes[shape]}
              accessibilityState={{ checked, disabled }}
              disabled={disabled}
              onPress={() => onChange({ shape })}
              style={[
                styles.shape,
                {
                  borderRadius: radii.control,
                  padding: spacing.sm,
                  backgroundColor: checked ? colors.soft : colors.surface,
                  borderColor: checked ? colors.primary : colors.hairline,
                },
              ]}>
              <PillArt shape={shape} colour={value.colour} size={52} />
              <Text style={[typography.caption, { color: checked ? colors.onSoft : colors.mutedText }]}>
                {t.look.shapes[shape]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {value.shape && (
        <View style={[styles.row, styles.dots]}>
          {COLOURS.map((colour) => {
            const checked = (value.colour ?? 'indigo') === colour;
            return (
              <Pressable
                key={colour}
                accessibilityRole="radio"
                accessibilityLabel={t.look.colourLabel(t.look.colours[colour])}
                accessibilityState={{ checked, disabled }}
                disabled={disabled}
                onPress={() => onChange({ colour })}
                style={[
                  styles.dot,
                  {
                    width: minTouchTarget,
                    height: minTouchTarget,
                    borderColor: checked ? colors.primary : 'transparent',
                  },
                ]}>
                <View style={[styles.swatch, { backgroundColor: SWATCHES[colour], borderColor: colors.border }]} />
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  shape: { flexGrow: 1, flexBasis: 72, alignItems: 'center', borderWidth: 1.5 },
  dots: { justifyContent: 'space-between' },
  dot: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderRadius: 999 },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 1 },
});
