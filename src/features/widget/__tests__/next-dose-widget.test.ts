// The widget library turns the tree into Android views itself; this runs that step.

import { drawNextDose } from '../next-dose-widget';

jest.unmock('react-native-android-widget');

const { buildWidgetTree } = jest.requireActual<{
  buildWidgetTree: (tree: React.JSX.Element) => unknown;
}>('react-native-android-widget/src/api/build-widget-tree');

it.each(['light', 'dark'] as const)('can be turned into Android views (%s)', (mode) => {
  const view = { heading: 'Next dose', lines: ['08:00', 'Saturday, 26 December', '2 medicines'] };

  const built = JSON.stringify(buildWidgetTree(drawNextDose(view)[mode]));

  for (const line of [view.heading, ...view.lines]) expect(built).toContain(line);
  expect(built).toContain('OPEN_APP');
});
