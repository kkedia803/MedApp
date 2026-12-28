import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';

import { useReducedMotion } from '@/components/use-reduced-motion';
import { useLargeText } from '@/components/use-large-text';
import { useScreenTime } from '@/components/sky/use-phase';
import { skies, type SkyPhase } from '@/theme/sky';
import { SkyContext } from '@/theme/sky-context';

import { type CloudSpot, Clouds, Hills, Sky, Stars, Sun } from './scenery';

/** The sky of a phase in the phone's appearance. Without one, the phone's own clock decides. */
export function useSkyLook(phase?: SkyPhase) {
  const mode = useColorScheme() === 'dark' ? 'dark' : 'light';
  const own = useScreenTime();
  return skies[mode][phase ?? own];
}

type Props = {
  children: ReactNode;
  phase?: SkyPhase;
  /** How high the front hill is. */
  hills: number;
  /** Where the sun stands, or for a screen with a sun path, what draws it. */
  sun?: { x: number; y: number } | ((moon: boolean) => ReactNode);
  clouds?: readonly CloudSpot[];
  /** False while another screen is in front: nothing moves then. */
  active?: boolean;
  /** Drawn behind the content, over the hills. */
  behind?: ReactNode;
};

/** A page under the sky: scenery, then the content in the sky's ink. */
export function SkyView({ children, phase, hills, sun, clouds = [], active = true, behind }: Props) {
  const look = useSkyLook(phase);
  const reduced = useReducedMotion();
  const large = useLargeText();
  const moving = active && !reduced;
  const own = useScreenTime();
  const night = (phase ?? own) === 'night';
  const stars = !large && night;
  // Clouds are for a light morning or day sky only.
  const cloudy = !large && look.ink === 'dark';

  return (
    <View style={[styles.fill, { backgroundColor: look.gradient[0] }]}>
      {active && <StatusBar style={look.ink === 'white' ? 'light' : 'dark'} />}
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={StyleSheet.absoluteFill}>
        <Sky look={look} still={reduced} />
        {stars && <Stars moving={moving} />}
        {typeof sun === 'function' ? sun(night) : sun && <Sun {...sun} moon={night} />}
        {cloudy && <Clouds spots={clouds} moving={moving} />}
        <Hills look={look} front={hills} />
        {behind}
      </View>
      <SkyContext.Provider value={{ ink: look.ink, bare: true }}>{children}</SkyContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
