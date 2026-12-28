import { render, screen } from '@testing-library/react-native';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { skies, veils } from '@/theme/sky';

import { Hills } from '../scenery';
import {
  CARD_MS,
  FLY_MS,
  NEXT_DELAY_MS,
  NEXT_MS,
  RING_MS,
  SHEET_IN_MS,
  SHEET_OUT_MS,
  SNAP,
  SUN_MS,
  TAB_MS,
} from '../timing';

const sources = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });

it('never bounces: the one spring gives its mass and is critically damped', () => {
  expect(SNAP.mass).toBe(1);
  expect(SNAP.damping / (2 * Math.sqrt(SNAP.stiffness * SNAP.mass))).toBe(1);
  expect(SNAP.overshootClamping).toBe(true);

  // Reanimated's defaults bounce, so every spring in the app has to be that one.
  const springs = sources('src').flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/withSpring\(([^;]*?)\)\)?[;,]/g)].map((found) => found[1]),
  );
  expect(springs.length).toBeGreaterThan(0);
  expect(springs.filter((args) => !args.endsWith('SNAP'))).toEqual([]);
});

it('keeps a recorded dose under 900ms, and screens and panels between 200 and 260ms', () => {
  expect(FLY_MS + Math.max(SUN_MS, RING_MS)).toBeLessThan(900);
  expect(NEXT_DELAY_MS + NEXT_MS).toBeLessThan(900);
  for (const ms of [TAB_MS, CARD_MS, SHEET_IN_MS, SHEET_OUT_MS]) {
    expect(ms).toBeGreaterThanOrEqual(200);
    expect(ms).toBeLessThanOrEqual(260);
  }
});

it('dims the scenery a little by day, and more on dusk, night and in dark mode', async () => {
  const veil = () => screen.getByTestId('veil', { includeHiddenElements: true }).props.style[1];

  const view = await render(<Hills look={skies.light.day} front={106} />);
  expect(veil()).toEqual({ backgroundColor: '#f7f6fd', opacity: 0.25 });

  for (const look of [skies.light.dawn]) {
    await view.rerender(<Hills look={look} front={106} />);
    expect(veil().opacity).toBe(veils.dark.sky);
  }
  for (const look of [skies.light.dusk, skies.light.night, ...Object.values(skies.dark)]) {
    await view.rerender(<Hills look={look} front={106} />);
    expect(veil()).toEqual({ backgroundColor: '#100e1f', opacity: 0.4 });
  }
});
