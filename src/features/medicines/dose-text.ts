import type { Shape } from './look';

const UNITS: Record<Shape, string> = { capsule: 'capsule', tablet: 'tablet', softgel: 'softgel', drops: 'drop' };
const NAMES = Object.values(UNITS);

/**
 * The dose one more or one less: "1 capsule" ⇄ "2 capsules". An empty dose starts
 * at one of the chosen shape; words the app does not know are left as typed.
 */
export function stepDose(doseText: string, by: 1 | -1, shape?: Shape): string {
  const unit = UNITS[shape ?? 'tablet'];
  const match = /^(\d+(?:\.\d+)?)(\s*)(.*)$/.exec(doseText.trim());
  if (!match) return doseText.trim() ? doseText : `1 ${unit}`;

  const [, number, space, rest] = match;
  // Rounded: 2.3 - 1 is 1.2999999999999998 to a computer.
  const next = Math.round((Number(number) + by) * 100) / 100;
  if (next <= 0) return doseText;
  const known = NAMES.find((name) => rest === name || rest === `${name}s`);
  return `${next}${space}${known ? (next > 1 ? `${known}s` : known) : rest}`;
}
