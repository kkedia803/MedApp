import { router } from 'expo-router';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { closeModal } from '@/features/groups/close-modal';
import { useStrings } from '@/i18n';

import { PersonRow } from './person-row';
import { Section } from './section';
import { useCircle } from './use-circle';

/** Everyone you share a group with, once each, by whether they may edit your medicines. */
export function PeopleScreen() {
  const t = useStrings();
  const { data: circle, failed, reload } = useCircle();
  const others = circle?.people.filter((person) => person.userId !== circle.viewerId) ?? [];
  const editors = others.filter((person) => circle!.care.editors.includes(person.userId));
  const viewers = others.filter((person) => !editors.includes(person));

  const rows = (people: typeof others) =>
    people.map((person) => (
      <PersonRow
        key={person.userId}
        id={person.userId}
        name={person.name}
        onPress={() => router.push({ pathname: '/people/[userId]', params: { userId: person.userId } })}
      />
    ));

  return (
    <ModalFrame calm title={t.people.title} accent={t.people.titleAccent} onClose={() => closeModal('/settings')}>
      {failed && (
        <>
          <Message tone="error">{t.people.loadFailed}</Message>
          <Button label={t.common.tryAgain} onPress={reload} />
        </>
      )}
      {!circle && !failed && <Message>{t.people.loading}</Message>}
      {circle && others.length === 0 && <Message>{t.people.none}</Message>}
      {others.length > 0 && (
        <>
          <Section title={t.people.canEdit} icon="edit" count={editors.length} strong>
            {rows(editors)}
          </Section>
          <Section title={t.people.viewOnly} icon="visibility" count={viewers.length}>
            {rows(viewers)}
          </Section>
          <Message tone="muted">{t.people.footer}</Message>
        </>
      )}
    </ModalFrame>
  );
}
