import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';

import { language, setLanguage, strings } from '..';
import { loadLanguage, readLanguageChoice, setLanguageChoice } from '../choice';
import { en } from '../en';
import { hi } from '../hi';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-localization', () => ({ getLocales: jest.fn() }));

const phone = (languageCode: string) =>
  jest.mocked(getLocales).mockReturnValue([{ languageCode } as never]);

/** Every entry's path and kind, so a missing or misshapen one shows. */
function shape(value: unknown, path = ''): string[] {
  if (Array.isArray(value)) return value.flatMap((each, i) => shape(each, `${path}.${i}`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, each]) => shape(each, `${path}.${key}`));
  }
  return [`${path}:${typeof value}`];
}

/** Each string with an accent has to contain it, or the italic words are lost. */
function accents(words: typeof en): [string, string][] {
  return [
    [words.settings.title, words.settings.titleAccent],
    [words.medicines.title, words.medicines.titleAccent],
    [words.medicines.nothingTitle, words.medicines.nothingAccent],
    [words.signIn.headline, words.signIn.headlineAccent],
    [words.profile.title, words.profile.titleAccent],
    [words.profile.editTitle, words.profile.editAccent],
    [words.family.title, words.family.titleAccent],
    [words.family.betterTitle, words.family.betterAccent],
    [words.group.createTitle, words.group.createAccent],
    [words.join.title, words.join.titleAccent],
    [words.today.quietTitle, words.today.quietAccent],
    [words.today.yourDay, words.today.yourDayAccent],
    [words.form.editTitle, words.form.editAccent],
    ...words.form.steps.map(({ title, accent }): [string, string] => [title, accent]),
    [words.form.stopTitle('Test'), words.form.stopAccent('Test')],
    [words.group.leaveTitle('Test'), words.group.leaveAccent('Test')],
    [words.photo.title, words.photo.titleAccent],
    [words.history.weekHeading, words.history.weekAccent],
    [words.reminders.setUp, words.reminders.setUpAccent],
    [words.settings.deleteTitle, words.settings.deleteAccent],
    [words.asNeeded.againTitle, words.asNeeded.againAccent],
    [words.common.didNotLoad, words.common.didNotLoadAccent],
    [words.me.yourMedicines, words.me.medicinesAccent],
    [words.me.theirMedicines('Test'), words.me.medicinesAccent],
    [words.me.theirDay('Test'), words.me.dayAccent],
    [words.me.notNowTitle('Test'), words.me.notNowAccent],
    [words.me.allDone, words.me.allDoneAccent],
    [words.me.allRecorded, words.me.allRecordedAccent],
    [words.family.allOnTrack, words.family.allOnTrackAccent],
    [words.family.justYou, words.family.justYouAccent],
    [words.groups.title, words.groups.titleAccent],
    [words.groups.emptyTitle, words.groups.emptyAccent],
    [words.groups.showTitle('Test'), words.groups.showAccent('Test')],
    [words.people.title, words.people.titleAccent],
    [words.welcome.title('Test'), 'Test'],
    [words.history.title, words.history.titleAccent],
    [words.history.theirTitle('Test'), words.history.titleAccent],
    [words.form.whenTitle, words.form.whenAccent],
    [words.form.whenTitleFor('Test'), words.form.whenAccent],
  ];
}

beforeEach(async () => {
  await AsyncStorage.clear();
  setLanguage('en');
  phone('en');
});

it('says everything in both languages', () => {
  expect(shape(hi)).toEqual(shape(en));
});

it('leaves no text empty', () => {
  const empty = (value: unknown, path = ''): string[] => {
    if (typeof value === 'string') return value.trim() ? [] : [path];
    if (value && typeof value === 'object') {
      return Object.entries(value).flatMap(([key, each]) => empty(each, `${path}.${key}`));
    }
    return [];
  };

  expect([...empty(en), ...empty(hi)]).toEqual([]);
});

it.each([
  ['English', en],
  ['Hindi', hi],
])('finds every accent inside its %s title', (_, words) => {
  for (const [title, accent] of accents(words)) expect(title).toContain(accent);
});

it('names no medicine or person in the WhatsApp draft or the stock alerts', () => {
  for (const words of [en, hi]) {
    expect(typeof words.nudge.whatsappText).toBe('string');
    expect(typeof words.notifications.lowBody).toBe('string');
    expect(typeof words.notifications.expiryBody).toBe('string');
  }
});

it("follows the phone's language until one is chosen", async () => {
  phone('hi');
  await loadLanguage();
  expect(language()).toBe('hi');
  expect(strings().tabs.today).toBe('आज');

  await setLanguageChoice('en');
  await loadLanguage();
  expect(language()).toBe('en');
  expect(await readLanguageChoice()).toBe('en');

  await setLanguageChoice('phone');
  expect(language()).toBe('hi');
});

it('uses English for a phone in any other language', async () => {
  phone('fr');
  await loadLanguage();
  expect(language()).toBe('en');
});
