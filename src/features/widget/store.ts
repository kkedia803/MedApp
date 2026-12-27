import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Snapshot } from './view';

const SNAPSHOT = 'medapp.widget.snapshot';
const NAMES = 'medapp.widget.showNames';

export async function readSnapshot(): Promise<Snapshot | null> {
  const value = await AsyncStorage.getItem(SNAPSHOT);
  if (!value) return null;
  try {
    return JSON.parse(value) as Snapshot;
  } catch {
    return null;
  }
}

export const writeSnapshot = (snapshot: Snapshot) =>
  AsyncStorage.setItem(SNAPSHOT, JSON.stringify(snapshot));

export const areNamesShown = async () => (await AsyncStorage.getItem(NAMES)) !== null;

export const setNamesShown = (shown: boolean) =>
  shown ? AsyncStorage.setItem(NAMES, '1') : AsyncStorage.removeItem(NAMES);

/** Everything, the choice about names too: the next person makes their own. */
export const clearWidgetStore = () => AsyncStorage.multiRemove([SNAPSHOT, NAMES]);
