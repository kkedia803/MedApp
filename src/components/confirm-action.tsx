import { View } from 'react-native';

import { useTheme } from '@/theme/use-theme';

import { Button } from './button';
import { Message } from './message';

type Props = {
  /** Names what will happen and what is lost. */
  message: string;
  cancelLabel: string;
  confirmLabel: string;
  /** `primary` when what is confirmed destroys nothing. */
  confirmVariant?: 'primary' | 'danger';
  busyLabel: string;
  busy: boolean;
  error?: string;
  onCancel: () => void;
  onConfirm: () => void;
};

/** An inline "are you sure". */
export function ConfirmAction(props: Props) {
  const { colors, spacing, radii } = useTheme();

  return (
    <View
      style={{
        gap: spacing.sm,
        padding: spacing.md,
        borderWidth: 1,
        borderRadius: radii.card,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}>
      <Message>{props.message}</Message>
      {props.error && <Message tone="error">{props.error}</Message>}
      <Button
        label={props.cancelLabel}
        variant="secondary"
        disabled={props.busy}
        onPress={props.onCancel}
      />
      <Button
        label={props.busy ? props.busyLabel : props.confirmLabel}
        variant={props.confirmVariant ?? 'danger'}
        busy={props.busy}
        onPress={props.onConfirm}
      />
    </View>
  );
}
