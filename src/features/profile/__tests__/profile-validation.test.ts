import { validateProfile } from '../profile-validation';
import { getDeviceTimeZone, searchTimeZones } from '../time-zones';

const mockZone = { current: 'Asia/Kolkata' as string | null };
jest.mock('expo-localization', () => ({
  getCalendars: () => [{ timeZone: mockZone.current }],
}));

const valid = { displayName: 'Rin', timezone: 'Asia/Kolkata', phone: '' };

describe('validateProfile', () => {
  it('trims the name and stores an empty phone as null', () => {
    expect(validateProfile({ ...valid, displayName: '  Rin  ', phone: '  ' }).profile).toEqual({
      display_name: 'Rin',
      timezone: 'Asia/Kolkata',
      phone: null,
    });
  });

  it('strips spacing and punctuation from the phone number', () => {
    expect(validateProfile({ ...valid, phone: '+1 (202) 555-01.23' }).profile?.phone).toBe(
      '+12025550123',
    );
  });

  it.each([
    '2025550123',
    '+02025550123',
    '+12345',
    '+1234567890123456',
    '+1202555abcd',
    '++12025550123',
  ])('rejects the phone number %s', (phone) => {
    expect(validateProfile({ ...valid, phone }).errors?.phone).toMatch(/country code/);
  });

  it('requires a name and a time zone', () => {
    expect(validateProfile({ displayName: '   ', timezone: '', phone: '' }).errors).toEqual({
      displayName: 'Enter the name your group will see.',
      timezone: 'Choose your time zone.',
    });
  });

  it('limits the name to 60 characters, counting an emoji as one', () => {
    expect(validateProfile({ ...valid, displayName: '🙂'.repeat(60) }).profile).toBeDefined();
    expect(validateProfile({ ...valid, displayName: 'a'.repeat(61) }).errors?.displayName).toBe(
      'Use 60 characters or fewer.',
    );
  });
});

describe('time zones', () => {
  it.each([
    ['Asia/Kolkata', 'Asia/Kolkata'],
    ['UTC', 'UTC'],
    ['GMT+05:30', ''],
    [null, ''],
  ])('reads the device zone %s as "%s"', (device, expected) => {
    mockZone.current = device;
    expect(getDeviceTimeZone()).toBe(expected);
  });

  it('searches by city, ignoring case and treating spaces as underscores', () => {
    expect(searchTimeZones('new york')).toEqual(['America/New_York']);
  });
});
