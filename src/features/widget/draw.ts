// Puts the stored snapshot on the widgets that are on the home screen.

import { requestWidgetUpdate } from 'react-native-android-widget';

import { drawNextDose, WIDGET_NAME } from './next-dose-widget';
import { readSnapshot } from './store';
import { widgetView } from './view';

export async function redrawWidget(userId: string | null | undefined): Promise<void> {
  const view = widgetView(await readSnapshot(), userId, Date.now());
  await requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: () => drawNextDose(view) });
}
