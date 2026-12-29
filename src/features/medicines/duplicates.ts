// The same medicine typed into two groups, before a medicine belonged to its owner: two
// reminders and two counts. Never merged by itself, as two entries of one name can be a
// morning and a night strength: the owner is shown both and decides.

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Medicine } from './medicines-api';

export const normalName = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

export const sameName = (a: string, b: string) => normalName(a) === normalName(b);

export const pairKey = (a: string, b: string) => [a, b].sort().join('|');

/** The first two active medicines of one name that have not been called different. */
export function firstDuplicate(
  medicines: Medicine[],
  different: ReadonlySet<string>,
): [Medicine, Medicine] | undefined {
  const active = medicines.filter((medicine) => medicine.active);
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const [a, b] = [active[i], active[j]];
      if (
        a.forUserId === b.forUserId &&
        sameName(a.name, b.name) &&
        !different.has(pairKey(a.id, b.id))
      ) {
        return [a, b];
      }
    }
  }
  return undefined;
}

export const differentKey = (userId: string) => `medapp.notSame.${userId}`;

export async function readDifferent(userId: string): Promise<Set<string>> {
  const stored = await AsyncStorage.getItem(differentKey(userId));
  return new Set(stored ? (JSON.parse(stored) as string[]) : []);
}

/** Kept on this phone only: ids, never names. */
export async function markDifferent(userId: string, pair: string): Promise<void> {
  const all = await readDifferent(userId);
  all.add(pair);
  await AsyncStorage.setItem(differentKey(userId), JSON.stringify([...all]));
}
