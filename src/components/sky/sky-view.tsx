import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useEffect } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useReducedMotion } from '@/components/use-reduced-motion';
import { useLargeText } from '@/components/use-large-text';
import { useScreenTime } from '@/components/sky/use-phase';
import { skies, type SkyPhase } from '@/theme/sky';
import { SkyContext } from '@/theme/sky-context';

import { type CloudSpot, Clouds, Hills, Sky, Stars, Sun } from './scenery';
import { ease, FADE_MS, TAB_MS } from './timing';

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
  /** Which tab this is: its content comes in as the tab is chosen. */
  tab?: 'me' | 'medicines' | 'family';
  /** How long the sky waits before changing, for a pill still on its way. */
  delay?: number;
};

/** A page under the sky: scenery, then the content in the sky's ink. */
export function SkyView({ children, phase, hills, sun, clouds = [], active = true, tab, delay }: Props) {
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
        <Sky look={look} still={reduced} delay={delay} />
        {stars && <Stars moving={moving} />}
        {typeof sun === 'function' ? sun(night) : sun && <Sun {...sun} moon={night} />}
        {cloudy && <Clouds spots={clouds} moving={moving} />}
        <Hills look={look} front={hills} />
      </View>
      <SkyContext.Provider value={{ ink: look.ink, bare: true }}>
        {tab ? (
          <TabPage name={tab} active={active} reduced={reduced}>
            {children}
          </TabPage>
        ) : (
          children
        )}
      </SkyContext.Provider>
    </View>
  );
}

/** The tab last in front: coming back from a card or sheet over it is not a change of tab. */
let lastTab: string | undefined;

type TabProps = { children: ReactNode; name: string; active: boolean; reduced: boolean };

/** A tab's content, fading in and rising a little when the tab is chosen. */
function TabPage({ children, name, active, reduced }: TabProps) {
  const shown = useSharedValue(1);

  useEffect(() => {
    if (!active || lastTab === name) return;
    lastTab = name;
    shown.set(0);
    shown.set(
      withTiming(1, {
        duration: reduced ? FADE_MS : TAB_MS,
        easing: ease.out,
        reduceMotion: ReduceMotion.Never,
      }),
    );
  }, [name, active, reduced, shown]);

  const style = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: reduced ? 0 : (1 - shown.get()) * 8 }],
  }));
  return <Animated.View style={[styles.fill, style]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
