import { Button } from './button';
import { Message } from './message';
import { Sheet } from './sheet';
import { Title } from './title';

type Props = {
  title?: string;
  accent?: string;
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

/** An "are you sure" sheet. */
export function ConfirmAction(props: Props) {
  return (
    <Sheet onClose={() => !props.busy && props.onCancel()}>
      {props.title && (
        <Title size="heading" accent={props.accent}>
          {props.title}
        </Title>
      )}
      <Message>{props.message}</Message>
      {props.error && <Message tone="error">{props.error}</Message>}
      <Button
        label={props.busy ? props.busyLabel : props.confirmLabel}
        variant={props.confirmVariant ?? 'danger'}
        busy={props.busy}
        onPress={props.onConfirm}
      />
      <Button
        label={props.cancelLabel}
        variant="secondary"
        disabled={props.busy}
        onPress={props.onCancel}
      />
    </Sheet>
  );
}
