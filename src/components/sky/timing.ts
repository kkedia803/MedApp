// How everything moves (Daylight v2): quick, and never bouncing. Times are milliseconds.

import { Easing } from 'react-native-reanimated';

export const ease = {
  out: Easing.bezier(0.33, 1, 0.68, 1),
  in: Easing.bezier(0.32, 0, 0.67, 0),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  fly: Easing.bezier(0.4, 0, 0.2, 1),
};

export const PRESS_MS = 80;
/** The pill's way to the sun path; the dot lands as it arrives. */
export const FLY_MS = 460;
export const LAND_MS = 200;
export const RING_MS = 240;
/** The sun and the sky follow once the pill is there. */
export const SUN_MS = 260;
/** Undo takes the same way back. */
export const UNDO_FLY_MS = 360;
/** The next picture. Its name and button are there from the first moment. */
export const NEXT_DELAY_MS = 120;
export const NEXT_MS = 200;
export const TAB_MS = 200;
export const CARD_MS = 220;
export const SHEET_IN_MS = 240;
export const SHEET_OUT_MS = 200;
export const BAR_MS = 240;
export const NUDGE_MS = 420;
/** With animations removed, things still fade rather than blink. */
export const FADE_MS = 150;

/**
 * The only spring: a dragged sheet going back. Mass is given, as Reanimated's own
 * default of 4 is what made it bounce, and the damping ratio is 1.
 */
export const SNAP = { mass: 1, stiffness: 400, damping: 40, overshootClamping: true } as const;
