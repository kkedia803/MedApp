import AsyncStorage from '@react-native-async-storage/async-storage';
import { requestWidgetUpdate } from 'react-native-android-widget';

import { currentUser } from '@/features/reminders/dose-api';
import { setLanguage } from '@/i18n';

import { handleWidgetTask } from '../register';
import { redrawWidget } from '../draw';
import { clearWidgetStore, readSnapshot, setNamesShown, writeSnapshot } from '../store';
import { DUE_MS, toSnapshot, widgetView } from '../view';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/features/reminders/dose-api', () => ({ currentUser: jest.fn() }));
jest.mock('@/i18n/choice', () => ({ loadLanguage: jest.fn(async () => {}) }));

const NOW = new Date(2026, 11, 26, 7, 0).getTime();
const HOUR = 60 * 60_000;
const dose = (id: string, inHours: number, over = {}) => ({
  id,
  scheduledAt: NOW + inHours * HOUR,
  status: 'pending',
  medicine: `Test medicine ${id}`,
  ...over,
});
const snapshot = (showNames = false) =>
  toSnapshot('user-1', [dose('a', 1), dose('b', 1), dose('c', 5)], new Set(), showNames, NOW);

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  setLanguage('en');
});

it('keeps only waiting doses of the coming week, without names unless asked', () => {
  const kept = toSnapshot(
    'user-1',
    [
      dose('old', -1),
      dose('taken', 1, { status: 'taken' }),
      dose('tapped', 1),
      dose('far', 24 * 8),
      dose('next', 2),
    ],
    new Set(['tapped']),
    false,
    NOW,
  );

  expect(kept.doses).toEqual([{ id: 'next', scheduledAt: NOW + 2 * HOUR }]);
  expect(JSON.stringify(snapshot())).not.toContain('Test medicine');
});

it('says when the next dose is and how many medicines, not which', () => {
  const view = widgetView(snapshot(), 'user-1', NOW);

  expect(view.heading).toBe('Next dose');
  expect(view.lines).toEqual(['08:00', 'Saturday, 26 December', '2 medicines']);
});

it('names the medicines when asked to', () => {
  expect(widgetView(snapshot(true), 'user-1', NOW).lines[2]).toBe(
    'Test medicine a, Test medicine b',
  );
});

it('keeps a dose as due for half an hour, then moves on', () => {
  expect(widgetView(snapshot(), 'user-1', NOW + HOUR).heading).toBe('Due now');
  expect(widgetView(snapshot(), 'user-1', NOW + HOUR + DUE_MS).lines[2]).toBe('1 medicine');
  expect(widgetView(snapshot(), 'user-1', NOW + 6 * HOUR)).toEqual({
    heading: 'No doses in the next 7 days',
    lines: ['Open MedApp'],
  });
});

it.each([
  ['signed out', null],
  ['someone else signed in', 'user-2'],
])('shows no data when %s', (_, userId) => {
  expect(widgetView(snapshot(true), userId, NOW)).toEqual({
    heading: 'MedApp',
    lines: ['Open MedApp'],
  });
});

it('is written in the chosen language', () => {
  setLanguage('hi');
  expect(widgetView(snapshot(), 'user-1', NOW).heading).toBe('अगली खुराक');
});

it('draws on the widgets on the home screen, and forgets everything when cleared', async () => {
  await writeSnapshot(snapshot(true));
  await setNamesShown(true);

  await redrawWidget('user-1');
  expect(requestWidgetUpdate).toHaveBeenCalledWith(
    expect.objectContaining({ widgetName: 'NextDose' }),
  );

  await clearWidgetStore();
  expect(await readSnapshot()).toBeNull();
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});

it('draws no data for Android once signed out, even with a snapshot left over', async () => {
  await writeSnapshot(snapshot(true));
  jest.mocked(currentUser).mockResolvedValue({ kind: 'signed-out' });
  const renderWidget = jest.fn();

  await handleWidgetTask({ widgetAction: 'WIDGET_UPDATE', renderWidget } as never);

  expect(JSON.stringify(renderWidget.mock.calls[0][0])).not.toContain('Test medicine');
});
