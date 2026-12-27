import { strings } from '@/i18n';
import { en } from '@/i18n/en';
import { hi } from '@/i18n/hi';

import type { Shape } from './look';

/**
 * The dose one more or one less: "1 capsule" ⇄ "2 capsules". An empty dose starts
 * at one of the chosen shape; words the app does not know are left as typed.
 */
export function stepDose(doseText: string, by: 1 | -1, shape?: Shape): string {
  const [unit] = strings().look.units[shape ?? 'tablet'];
  const typed = doseText.trim().replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x966));
  const match = /^(\d+(?:\.\d+)?)(\s*)(.*)$/.exec(typed);
  if (!match) return typed ? doseText : `1 ${unit}`;

  const [, number, space, rest] = match;
  // Rounded: 2.3 - 1 is 1.2999999999999998 to a computer.
  const next = Math.round((Number(number) + by) * 100) / 100;
  if (next <= 0) return doseText;
  // In the language the word was typed in, whatever the app's is now.
  const known = [en, hi]
    .flatMap((words) => Object.values(words.look.units))
    .find((pair) => pair.includes(rest));
  return `${next}${space}${known ? known[next > 1 ? 1 : 0] : rest}`;
}
