import { fireEvent, render, screen } from '@testing-library/react-native';

import { ProfileForm } from '../profile-form';

const blank = { displayName: '', timezone: 'Asia/Kolkata', phone: '' };

async function renderForm(onSubmit = jest.fn().mockResolvedValue(undefined)) {
  await render(<ProfileForm initialValues={blank} onSubmit={onSubmit} />);
  return onSubmit;
}

const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);
const save = () => fireEvent.press(screen.getByText('Save profile'));

it('starts blank with the given time zone', async () => {
  await renderForm();

  expect(screen.getByLabelText('Name').props.value).toBe('');
  expect(screen.getByLabelText('Phone (optional)').props.value).toBe('');
  expect(screen.getByText('Asia/Kolkata')).toBeTruthy();
});

it('shows field errors and does not save', async () => {
  const onSubmit = await renderForm();
  await type('Phone (optional)', '555 0123');

  await save();

  expect(screen.getByText('Enter the name your group will see.')).toBeTruthy();
  expect(screen.getByText(/Start with \+ and your country code/)).toBeTruthy();
  expect(onSubmit).not.toHaveBeenCalled();
});

it('clears a field error once the field changes', async () => {
  await renderForm();
  await save();

  await type('Name', 'R');

  expect(screen.queryByText('Enter the name your group will see.')).toBeNull();
});

it('saves the cleaned values with a chosen time zone', async () => {
  const onSubmit = await renderForm();
  await type('Name', ' Rin ');
  await type('Phone (optional)', '+1 202 555 0123');
  await fireEvent.press(screen.getByRole('button', { name: /^Time zone/ }));
  await type('Search time zones', 'london');
  await fireEvent.press(screen.getByText('Europe/London'));

  await save();

  expect(onSubmit).toHaveBeenCalledWith({
    display_name: 'Rin',
    timezone: 'Europe/London',
    phone: '+12025550123',
  });
});

it('shows progress and blocks a second save while saving', async () => {
  const onSubmit = await renderForm(jest.fn(() => new Promise<void>(() => {})));
  await type('Name', 'Rin');

  await save();
  await fireEvent.press(screen.getByText('Saving profile…'));

  expect(onSubmit).toHaveBeenCalledTimes(1);
});

it('keeps the entries and offers a retry when saving fails', async () => {
  const onSubmit = await renderForm(
    jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined),
  );
  await type('Name', 'Rin');
  await save();

  expect(await screen.findByText("Couldn't save your profile.")).toBeTruthy();
  expect(screen.getByLabelText('Name').props.value).toBe('Rin');
  await fireEvent.press(screen.getByText('Try again'));

  expect(onSubmit).toHaveBeenCalledTimes(2);
  expect(screen.queryByText("Couldn't save your profile.")).toBeNull();
});

it('puts a time zone the database rejects next to that field', async () => {
  await renderForm(jest.fn().mockRejectedValue({ code: '22023' }));
  await type('Name', 'Rin');

  await save();

  expect(await screen.findByText('Choose another time zone.')).toBeTruthy();
});
