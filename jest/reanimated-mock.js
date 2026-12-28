// Stands in for react-native-reanimated under Jest (see jest.config.js). Animations run
// on a native thread; here each value jumps to where it would end, so tests look at end states.
const React = require('react');
const { View } = require('react-native');

const builder = () => {
  const entering = {};
  for (const step of ['delay', 'duration', 'easing']) entering[step] = () => entering;
  return entering;
};
const shared = (first) => {
  const box = { value: first, get: () => box.value, set: (next) => (box.value = next) };
  return box;
};
const same = (value) => value;

module.exports = {
  __esModule: true,
  default: { View },
  useSharedValue: (first) => React.useState(() => shared(first))[0],
  useAnimatedStyle: (style) => style(),
  withTiming: same,
  withSpring: same,
  ReduceMotion: { Never: 'never', System: 'system' },
  withRepeat: same,
  withDelay: (_delay, value) => value,
  withSequence: (...steps) => steps[steps.length - 1],
  cancelAnimation: () => {},
  Easing: new Proxy({}, { get: () => () => same }),
  FadeIn: builder(),
  FadeInDown: builder(),
  ZoomIn: builder(),
};
