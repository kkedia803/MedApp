// The language setting of this phone. Kept through sign out: it is not a person's data.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';

import { type Language, setLanguage } from '.';

export type LanguageChoice = 'phone' | Language;

const KEY = 'medapp.language';

function phoneLanguage(): Language {
  try {
    return getLocales?.()[0]?.languageCode === 'hi' ? 'hi' : 'en';
  } catch {
    return 'en';
  }
}

export async function readLanguageChoice(): Promise<LanguageChoice> {
  const stored = await AsyncStorage.getItem(KEY);
  return stored === 'en' || stored === 'hi' ? stored : 'phone';
}

const resolve = (choice: LanguageChoice) => (choice === 'phone' ? phoneLanguage() : choice);

/** Puts the saved choice into use. A background task calls this before it says anything. */
export async function loadLanguage(): Promise<void> {
  setLanguage(resolve(await readLanguageChoice().catch(() => 'phone' as const)));
}

export async function setLanguageChoice(choice: LanguageChoice): Promise<void> {
  if (choice === 'phone') await AsyncStorage.removeItem(KEY);
  else await AsyncStorage.setItem(KEY, choice);
  setLanguage(resolve(choice));
}
