import { StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { Message } from '@/components/message';
import { useTheme } from '@/theme/use-theme';

type Props = TextInputProps & { label: string; help?: string; error?: string };

export function LabeledField({ label, help, error, style, ...input }: Props) {
  const { colors, typography, spacing, radii, minTouchTarget } = useTheme();

  return (
    <View style={{ gap: spacing.sm }}>
      <Message>{label}</Message>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error ?? help}
        placeholderTextColor={colors.mutedText}
        cursorColor={colors.primary}
        style={[
          typography.body,
          styles.input,
          {
            minHeight: minTouchTarget,
            paddingHorizontal: spacing.md,
            borderRadius: radii.control,
            color: colors.text,
            backgroundColor: colors.surface,
            borderColor: error ? colors.dangerText : colors.border,
          },
          style,
        ]}
        {...input}
      />
      {help && <Message tone="muted">{help}</Message>}
      {error && <Message tone="error">{error}</Message>}
    </View>
  );
}

const styles = StyleSheet.create({ input: { borderWidth: 1 } });
