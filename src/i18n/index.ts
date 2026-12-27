// The language in use. No native imports, so anything may read it; `choice.ts` decides it.

import { useSyncExternalStore } from 'react';

import { en, type Strings } from './en';
import { hi } from './hi';

export type Language = 'en' | 'hi';
export type { Strings };

const DICTIONARIES: Record<Language, Strings> = { en, hi };

let current: Language = 'en';
const listeners = new Set<() => void>();

export const language = () => current;

/** For code outside components. Call it when the words are needed, not at import. */
export const strings = (): Strings => DICTIONARIES[current];

export function setLanguage(next: Language): void {
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
}

export function onLanguageChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The language, rendering again when it changes. */
export const useLanguage = () => useSyncExternalStore(onLanguageChange, language);

/** The words for a component. */
export function useStrings(): Strings {
  return DICTIONARIES[useLanguage()];
}
