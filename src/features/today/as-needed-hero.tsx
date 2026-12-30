import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Squash } from '@/components/sky/motion';
import { useAsNeeded, type AsNeededInput } from '@/features/doses/as-needed';
import { useStrings } from '@/i18n';

import { HeroArt, heroStyles, HeroTitle, Notice, QuietLink, type ArtRef } from './hero';

type Props = AsNeededInput & {
  photoUri?: string;
  moving: boolean;
  artRef?: ArtRef;
  above?: ReactNode;
};

/** When nothing scheduled is open: the first medicine taken only when needed. */
export function AsNeededHero({ photoUri, moving, artRef, above, ...input }: Props) {
  const t = useStrings();
  const actions = useAsNeeded(input);
  const { medicine } = input;
  const { busy, last, undo, context, summary, problem } = actions;

  return (
    <View style={heroStyles.hero}>
      <HeroArt
        dose={medicine}
        photoUri={photoUri}
        arrival="none"
        moving={moving}
        artRef={artRef}
      />
      <HeroTitle>{medicine.name}</HeroTitle>
      <Message style={heroStyles.centre}>{`${medicine.doseText} · ${t.schedule.asNeeded}`}</Message>
      <Message style={heroStyles.centre}>{summary}</Message>
      <View style={heroStyles.actions}>
        {problem && <Notice message={problem} />}
        {above}
        {actions.canEdit && !actions.asking && (
          <Squash moving={moving}>
            <Button
              big
              icon="check"
              label={busy ? t.common.saving : t.asNeeded.takeNow}
              accessibilityLabel={t.asNeeded.takeNowLabel(context)}
              busy={busy}
              onPress={actions.takeNow}
            />
          </Squash>
        )}
        {undo && !actions.asking && (
          <QuietLink
            back
            label={t.me.undoNamed(medicine.name)}
            accessibilityLabel={t.asNeeded.undoLabel(context)}
            disabled={busy}
            onPress={() => actions.takeBack(last)}
          />
        )}
      </View>
      {actions.confirmation}
    </View>
  );
}
