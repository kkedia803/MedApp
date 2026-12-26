// What is built outside the screens also follows the language.

import { setLanguage } from '..';
import { describeSchedules, formatDate, formatTime } from '@/features/medicines/date-time';
import { stepDose } from '@/features/medicines/dose-text';
import { newValues, validateMedicine } from '@/features/medicines/medicine-values';
import { stockNotes } from '@/features/medicines/stock';

beforeAll(() => setLanguage('hi'));
afterAll(() => setLanguage('en'));

it('writes dates, times and schedules in Hindi', () => {
  expect(formatDate('2026-12-26')).toBe('26 दिस 2026');
  expect(formatTime('21:05', false)).toBe('9:05 PM');
  const everyDay = [{ time: '08:00', days: [1, 2, 3, 4, 5, 6, 7] }];
  expect(describeSchedules(everyDay)).toContain('रोज़');
  expect(describeSchedules([], false, { repeatKind: 'as_needed' })).toBe('ज़रूरत पड़ने पर');
});

it('counts a dose up and down with Hindi units, and reads Hindi digits', () => {
  expect(stepDose('', 1, 'tablet')).toBe('1 गोली');
  expect(stepDose('1 गोली', 1)).toBe('2 गोलियां');
  expect(stepDose('२ गोलियां', -1)).toBe('1 गोली');
  // A dose typed in English stays English.
  expect(stepDose('1 tablet', 1)).toBe('2 tablets');
});

it('says what is wrong, and what is running out, in Hindi', () => {
  const { errors } = validateMedicine(newValues('user', '2026-12-26'));
  expect(errors?.name).toBe('दवा का नाम लिखें।');
  const notes = stockNotes({ quantity: 0, expiryDate: null, active: true, doseText: '1 tablet', schedules: [] } as never, '2026-12-26');
  expect(notes[0].text).toBe('कुछ नहीं बचा');
});
