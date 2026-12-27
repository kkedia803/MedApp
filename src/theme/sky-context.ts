import { createContext, createElement, type ReactNode, useContext } from 'react';

import type { SkyInk } from './sky';

/**
 * What is behind a component. `bare`: the sky itself, so text takes the sky's ink.
 * Otherwise a card on that sky. Null: an ordinary surface that follows the phone.
 */
export type SkySurface = { ink: SkyInk; bare: boolean } | null;

export const SkyContext = createContext<SkySurface>(null);

export const useSkySurface = () => useContext(SkyContext);

/** Inside a card on the sky: the usual text colours again. */
export function OnCard({ children }: { children: ReactNode }) {
  const sky = useSkySurface();
  return createElement(SkyContext.Provider, { value: sky && { ink: sky.ink, bare: false } }, children);
}
