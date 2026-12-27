import { en } from '@/i18n/en';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { fetchNudgeData, type NudgeData, recordWhatsApp, sendPushNudge } from '../nudge-api';
import { NudgeScreen } from '../nudge-screen';
import { whatsAppLink } from '../whatsapp';

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { dismissTo: jest.fn() },
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
    useLocalSearchParams: () => ({ doseId: 'dose-1' }),
  };
});
jest.mock('@/features/auth/auth-provider', () => ({
  useAuth: () => ({ profile: { id: 'rin', timezone: 'UTC' } }),
}));
jest.mock('@/features/doses/live-doses', () => ({ watchGroupDoses: () => () => {} }));
jest.mock('@/features/doses/use-doses', () => ({ useNow: () => Date.now() }));
jest.mock('@/features/groups/close-modal', () => ({ closeModal: jest.fn() }));
jest.mock('../nudge-api', () => ({
  PUSH_LIMIT_MS: 15 * 60_000,
  fetchNudgeData: jest.fn(),
  sendPushNudge: jest.fn(),
  recordWhatsApp: jest.fn(),
}));

const load = jest.mocked(fetchNudgeData);
const push = jest.mocked(sendPushNudge);
const record = jest.mocked(recordWhatsApp);
let openURL: jest.SpyInstance;

const data = (over: Partial<NudgeData['to']> = {}, rest: Partial<NudgeData> = {}): NudgeData => ({
  dose: {
    id: 'dose-1',
    groupId: 'fern',
    userId: 'ari',
    scheduledAt: Date.now(),
    medicine: 'Morning tablet',
    status: 'missed',
  },
  to: { name: 'Ari', timezone: 'UTC', phone: '+10000000002', ...over },
  history: [],
  ...rest,
});

beforeEach(() => {
  jest.clearAllMocks();
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  load.mockResolvedValue(data());
  record.mockResolvedValue();
});

const press = async (name: string) =>
  fireEvent.press(await screen.findByRole('button', { name }));

it('opens WhatsApp with the generic link, then records it', async () => {
  await render(<NudgeScreen />);
  await press('Open WhatsApp');

  expect(openURL).toHaveBeenCalledWith(whatsAppLink('+10000000002'));
  expect(openURL.mock.calls[0][0]).not.toMatch(/tablet|Ari/i);
  expect(record).toHaveBeenCalledWith('dose-1', 'ari');
});

it('shows what each message will say before it is sent', async () => {
  await render(<NudgeScreen />);

  expect(await screen.findByText('Dose nudge')).toBeOnTheScreen();
  expect(screen.getByText('Someone in your group nudged you to check a dose.')).toBeOnTheScreen();
  expect(screen.getByText(en.nudge.whatsappText)).toBeOnTheScreen();
  expect(screen.queryByText('Please check MedApp.')).toBeNull();
});

it('records nothing when WhatsApp cannot be opened', async () => {
  openURL.mockRejectedValue(new Error('no activity'));
  await render(<NudgeScreen />);
  await press('Open WhatsApp');

  expect(await screen.findByText("Couldn't open WhatsApp.")).toBeOnTheScreen();
  expect(record).not.toHaveBeenCalled();
});

it('offers only the app nudge without a phone number', async () => {
  load.mockResolvedValue(data({ phone: null }));
  await render(<NudgeScreen />);

  expect(await screen.findByText("Ari hasn't added a WhatsApp number.")).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Open WhatsApp' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Send app nudge' })).toBeEnabled();
});

it('says when the person has no phone to push to', async () => {
  push.mockResolvedValue({ result: 'no-device' });
  await render(<NudgeScreen />);
  await press('Send app nudge');

  expect(await screen.findByText("Ari's phone can't get app nudges yet.")).toBeOnTheScreen();
});

it('holds the app nudge for 15 minutes after the last one, and lists the history', async () => {
  load.mockResolvedValue(
    data(
      {},
      {
        history: [
          { id: '1', from: 'Rin', channel: 'push', at: Date.now() - 60_000 },
          { id: '2', from: null, channel: 'whatsapp', at: Date.now() - 120_000 },
        ],
      },
    ),
  );
  await render(<NudgeScreen />);

  expect(await screen.findByText(/You can send another app nudge at/)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Send app nudge' })).toBeDisabled();
  expect(screen.getByText(/^Rin · App nudge · /)).toBeOnTheScreen();
  expect(screen.getByText(/^A former member · Opened WhatsApp · /)).toBeOnTheScreen();
});

it('holds it too when only the server knows of a recent nudge', async () => {
  push.mockResolvedValue({ result: 'limited', nextAt: Date.now() + 5 * 60_000 });
  await render(<NudgeScreen />);
  await press('Send app nudge');

  expect(await screen.findByText(/You can send another app nudge at/)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Send app nudge' })).toBeDisabled();
});

it('offers to try again when sending fails', async () => {
  push.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ result: 'sent' });
  await render(<NudgeScreen />);
  await press('Send app nudge');
  expect(await screen.findByText("Couldn't send the nudge.")).toBeOnTheScreen();
  await press('Try again');

  expect(await screen.findByText(/^Nudge sent at/)).toBeOnTheScreen();
});

it('takes the actions away once the dose is recorded', async () => {
  const recorded = data();
  load.mockResolvedValue({ ...recorded, dose: { ...recorded.dose, status: 'taken' } });
  await render(<NudgeScreen />);

  expect(await screen.findByText('This dose is now taken.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Send app nudge' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Open WhatsApp' })).toBeNull();
});
