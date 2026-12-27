import { useEffect, useState } from 'react';

import { Choice } from '@/components/choice';
import { ListGroup, ListItem } from '@/components/list-group';
import { Message } from '@/components/message';
import { Overline } from '@/components/section-heading';
import { setWidgetNames } from '@/features/reminders/engine';
import { requestReminderSync } from '@/features/reminders/events';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { areNamesShown } from './store';

/** Off unless asked for: anyone who sees the home screen can read them. */
export function WidgetSetting({ userId }: { userId: string }) {
  const t = useStrings();
  const { typography } = useTheme();
  const [shown, setShown] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    areNamesShown()
      .then(setShown)
      .catch(() => setShown(false));
  }, []);

  async function change(next: boolean) {
    setFailed(false);
    try {
      await setWidgetNames(userId, next);
      setShown(next);
      // Turning them on needs the names fetched again.
      requestReminderSync();
    } catch {
      setFailed(true);
    }
  }

  if (shown === null) return null;

  return (
    <>
      <Overline>{t.widget.settingsHeading}</Overline>
      <ListGroup>
        <ListItem>
          <Choice label={t.widget.showNames} checked={shown} onPress={() => change(!shown)} />
          <Message tone="muted" style={typography.caption}>
            {t.widget.showNamesHelp}
          </Message>
          {failed && <Message tone="error">{t.reminders.saveFailed}</Message>}
        </ListItem>
      </ListGroup>
    </>
  );
}
