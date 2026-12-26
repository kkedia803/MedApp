import { useEffect, useState } from 'react';

import { Chip, ChipRow } from '@/components/chip';
import { ListGroup, ListItem } from '@/components/list-group';
import { Overline } from '@/components/section-heading';
import { rewriteWaitingAlerts } from '@/features/reminders/engine';
import { useStrings } from '@/i18n';
import { type LanguageChoice, readLanguageChoice, setLanguageChoice } from '@/i18n/choice';

const CHOICES: LanguageChoice[] = ['phone', 'en', 'hi'];
/** Each language is named in itself, so it can be found from either. */
const OWN_NAMES = { en: 'English', hi: 'हिन्दी' };

export function LanguageSetting({ userId }: { userId: string }) {
  const t = useStrings();
  const [choice, setChoice] = useState<LanguageChoice>();

  useEffect(() => {
    readLanguageChoice()
      .then(setChoice)
      .catch(() => setChoice('phone'));
  }, []);

  async function choose(next: LanguageChoice) {
    setChoice(next);
    // Queued ahead of the sync that the change of language starts.
    rewriteWaitingAlerts(userId).catch(() => {});
    await setLanguageChoice(next).catch(() => {});
  }

  return (
    <>
      <Overline>{t.language.title}</Overline>
      <ListGroup>
        <ListItem>
          <ChipRow>
            {CHOICES.map((each) => (
              <Chip
                key={each}
                label={each === 'phone' ? t.language.phone : OWN_NAMES[each]}
                checked={choice === each}
                onPress={() => choose(each)}
              />
            ))}
          </ChipRow>
        </ListItem>
      </ListGroup>
    </>
  );
}
