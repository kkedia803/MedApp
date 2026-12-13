import { stepDose } from '../dose-text';

it('starts an empty dose at one of the chosen shape', () => {
  expect(stepDose('', 1, 'drops')).toBe('1 drop');
  expect(stepDose('  ', -1)).toBe('1 tablet');
});

it('counts up and down, keeping the unit right', () => {
  expect(stepDose('1 capsule', 1)).toBe('2 capsules');
  expect(stepDose('2 capsules', -1)).toBe('1 capsule');
  expect(stepDose('5 ml', 1)).toBe('6 ml');
});

it('never reaches zero or rewrites words it cannot count', () => {
  expect(stepDose('1 tablet', -1)).toBe('1 tablet');
  expect(stepDose('half a tablet', 1)).toBe('half a tablet');
});

it('counts decimals without stray digits', () => {
  expect(stepDose('2.3 ml', -1)).toBe('1.3 ml');
  expect(stepDose('1.1 ml', 1)).toBe('2.1 ml');
});
