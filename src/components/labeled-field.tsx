import { StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { Message } from '@/components/message';
import { useTheme } from '@/theme/use-theme';

type Props = TextInputProps & { label: string; help?: string; error?: string };

/** A card with its label inside and the typed value large below it. */
export function LabeledField({ label, help, error, style, ...input }: Props) {
  const { colors, typography, spacing, radii } = useTheme();

  return (
    <View style={{ gap: spacing.xs }}>
      <View
        style={[
          styles.box,
          {
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            borderRadius: radii.control,
            backgroundColor: colors.surface,
            borderColor: error ? colors.dangerText : colors.border,
          },
        ]}>
        <Message tone="muted" style={typography.caption}>
          {label}
        </Message>
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? help}
          placeholderTextColor={colors.mutedText}
          cursorColor={colors.primary}
          style={[
            // A hint is not a value, so it is not as heavy.
            input.value ? typography.doseName : typography.body,
            styles.input,
            { color: colors.text },
            style,
          ]}
          {...input}
        />
      </View>
      {help && (
        <Message tone="muted" style={[typography.caption, { paddingHorizontal: spacing.xs }]}>
          {help}
        </Message>
      )}
      {error && <Message tone="error">{error}</Message>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1 },
  input: { minHeight: 48, padding: 0 },
});
