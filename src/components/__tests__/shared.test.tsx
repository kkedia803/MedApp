import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { Button } from '../button';
import { Chip } from '../chip';
import { Choice } from '../choice';
import { ConfirmAction } from '../confirm-action';
import { ListGroup, ListRow } from '../list-group';
import { Rise } from '../motion';
import { Title } from '../title';

it('does not press a busy button', async () => {
  const press = jest.fn();
  await render(<Button label="Save" busy onPress={press} />);

  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

  expect(press).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
});

it('reads an accented title as one heading', async () => {
  await render(<Title accent="day">Your day</Title>);

  expect(screen.getByRole('header', { name: 'Your day' })).toBeTruthy();
});

it('says which chip and switch are on', async () => {
  const press = jest.fn();
  await render(
    <>
      <Chip label="After" checked onPress={press} />
      <Choice label="Reminders" checked={false} onPress={press} />
    </>,
  );

  expect(screen.getByRole('radio', { name: 'After' })).toBeChecked();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Reminders' }));
  expect(screen.getByRole('checkbox', { name: 'Reminders' })).not.toBeChecked();
  expect(press).toHaveBeenCalledTimes(1);
});

it('asks in a sheet, which stays while the answer is being saved', async () => {
  const cancel = jest.fn();
  const sheet = (busy: boolean) => (
    <ConfirmAction
      message="Stop it?"
      cancelLabel="Keep"
      confirmLabel="Stop"
      busyLabel="Stopping…"
      busy={busy}
      onCancel={cancel}
      onConfirm={() => {}}
    />
  );
  const view = await render(sheet(true));

  expect(screen.getByText('Stop it?')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Keep' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Stopping…' })).toBeDisabled();

  await view.rerender(sheet(false));
  await fireEvent.press(screen.getByRole('button', { name: 'Keep' }));
  expect(cancel).toHaveBeenCalled();
});

it('shows the end state at once when animations are removed', async () => {
  // jest.setup.js turns reduced motion on.
  await render(
    <Rise>
      <Text>Here</Text>
    </Rise>,
  );

  expect(screen.getByText('Here')).toBeVisible();
});

it('reads a row as one button and lets a danger row be pressed', async () => {
  const open = jest.fn();
  const out = jest.fn();
  await render(
    <ListGroup>
      <ListRow label="Demo family" value="Manage" icon="group" onPress={open} />
      {false}
      <ListRow label="Delete account" tone="danger" chevron={false} onPress={out} />
    </ListGroup>,
  );

  await fireEvent.press(screen.getByRole('button', { name: 'Demo family, Manage' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));

  expect(open).toHaveBeenCalledTimes(1);
  expect(out).toHaveBeenCalledTimes(1);
});

it('does not press a busy row', async () => {
  const press = jest.fn();
  await render(<ListRow label="Signing out…" busy chevron={false} onPress={press} />);

  await fireEvent.press(screen.getByRole('button', { name: 'Signing out…' }));

  expect(press).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Signing out…' })).toBeDisabled();
});
