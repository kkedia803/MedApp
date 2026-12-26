// Android asks for the widget while the app is closed, so this is registered at entry.

import { registerWidgetTaskHandler, type WidgetTaskHandlerProps } from 'react-native-android-widget';

import { currentUser } from '@/features/reminders/dose-api';
import { loadLanguage } from '@/i18n/choice';

import { drawNextDose } from './next-dose-widget';
import { readSnapshot } from './store';
import { widgetView } from './view';

export async function handleWidgetTask({ widgetAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  await loadLanguage();
  const [snapshot, user] = await Promise.all([readSnapshot(), currentUser()]);
  const userId = user.kind === 'user' ? user.id : user.kind === 'signed-out' ? null : undefined;
  renderWidget(drawNextDose(widgetView(snapshot, userId, Date.now())));
}

registerWidgetTaskHandler(handleWidgetTask);
