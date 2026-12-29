import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { Orb } from '@/components/orb';
import { Title } from '@/components/title';
import { membersOf, type Person, shareOf } from '@/features/permissions/circle';
import { useCircle } from '@/features/permissions/use-circle';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { closeModal } from './close-modal';
import type { Group } from './groups-api';
import { useGroups } from './groups-provider';

/** Faces shown on a group's card before "+4". */
const FACES = 5;

const open = (groupId: string) =>
  router.push({ pathname: '/groups/[groupId]', params: { groupId } });

/** Your groups, one card each. */
export function GroupsScreen() {
  const t = useStrings();
  const { groups, failed, reload } = useGroups();
  const { data: circle, failed: peopleFailed, reload: reloadPeople } = useCircle();
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  const create = () => router.push('/group/create');
  const join = () => router.push('/group/join');

  return (
    <ModalFrame calm title={t.groups.title} accent={t.groups.titleAccent} onClose={() => closeModal('/settings')}>
      {(failed || peopleFailed) && (
        <>
          <Message tone="error">{t.groups.loadFailed}</Message>
          <Button
            label={t.common.tryAgain}
            onPress={() => {
              reload();
              reloadPeople();
            }}
          />
        </>
      )}
      {!groups && !failed && <Message>{t.common.loadingGroups}</Message>}
      {groups?.length === 0 && <NoGroup />}
      {circle &&
        groups?.map((group) => (
          <GroupCard
            key={group.id}
            group={group}
            members={membersOf(circle, group.id)}
            shares={shareOf(circle, circle.viewerId, group.id)}
          />
        ))}
      {groups && (
        <>
          <Button label={t.group.create} icon="add" onPress={create} />
          <Button label={t.family.join} icon="key" variant="quiet" onPress={join} />
        </>
      )}
    </ModalFrame>
  );
}

type CardProps = { group: Group; members: Person[]; shares: boolean | null | undefined };

function GroupCard({ group, members, shares }: CardProps) {
  const t = useStrings();
  const { colors, typography, spacing, radii } = useTheme();
  const people = t.groups.people(members.length);
  const sharing =
    shares === true ? t.groups.shownHere : shares === false ? t.groups.hiddenHere : t.groups.askHere;

  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.groups.open(group.name, people, sharing)}
        onPress={() => open(group.id)}
        style={{ gap: spacing.sm }}>
        <View style={styles.row}>
          <View style={styles.fill}>
            <Title size="section">{group.name}</Title>
            <Message tone="muted" style={typography.caption}>
              {people}
            </Message>
          </View>
          <SymbolView
            name={{ android: 'chevron_right' }}
            size={24}
            tintColor={colors.mutedText}
            importantForAccessibility="no-hide-descendants"
          />
        </View>
        <View style={styles.faces}>
          {members.slice(0, FACES).map((member) => (
            <View key={member.userId} style={styles.face}>
              <Avatar id={member.userId} name={member.name} size={36} />
            </View>
          ))}
          {members.length > FACES && (
            <Text style={[typography.overline, styles.more, { color: colors.onSoft, backgroundColor: colors.soft }]}>
              {`+${members.length - FACES}`}
            </Text>
          )}
        </View>
      </Pressable>
      {shares === null ? (
        <View
          style={[
            styles.ask,
            { padding: spacing.md, gap: spacing.sm, borderRadius: radii.control, backgroundColor: colors.pending },
          ]}>
          <View style={styles.askWords}>
            <Text style={[typography.label, { color: colors.onPending }]}>{t.groups.askHere}</Text>
            <Text style={[typography.caption, { color: colors.onPending }]}>{t.groups.notChosen}</Text>
          </View>
          <Button
            label={t.groups.choose}
            accessibilityLabel={t.groups.chooseFor(group.name)}
            compact
            onPress={() => open(group.id)}
          />
        </View>
      ) : (
        <View style={[styles.row, styles.foot, { borderColor: colors.hairline }]}>
          <SymbolView
            name={{ android: shares ? 'visibility' : 'visibility_off' }}
            size={18}
            tintColor={colors.mutedText}
            importantForAccessibility="no-hide-descendants"
          />
          <Message tone="muted" style={[typography.caption, styles.fill]}>
            {sharing}
          </Message>
        </View>
      )}
    </Card>
  );
}

function NoGroup() {
  const t = useStrings();
  const { colors, typography, spacing } = useTheme();
  const points = [
    ['visibility', t.groups.canSee],
    ['notifications', t.groups.canRemind],
    ['edit', t.groups.canHelp],
  ] as const;

  return (
    <View style={{ gap: spacing.md }}>
      <Orb icon="group" />
      <Title size="heading" accent={t.groups.emptyAccent} style={styles.centre}>
        {t.groups.emptyTitle}
      </Title>
      <Message tone="muted" style={styles.centre}>
        {t.groups.emptyBody}
      </Message>
      <Card>
        <Message style={typography.label}>{t.groups.inGroup}</Message>
        {points.map(([icon, words]) => (
          <View key={icon} style={[styles.row, { gap: spacing.sm }]}>
            <SymbolView
              name={{ android: icon }}
              size={20}
              tintColor={colors.primary}
              importantForAccessibility="no-hide-descendants"
            />
            <Message style={styles.fill}>{words}</Message>
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fill: { flex: 1 },
  faces: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', paddingLeft: 6 },
  face: { marginLeft: -6 },
  more: { marginLeft: 4, borderRadius: 18, paddingHorizontal: 8, paddingVertical: 8, overflow: 'hidden' },
  ask: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  askWords: { flexGrow: 1, flexShrink: 1, flexBasis: 160 },
  foot: { borderTopWidth: 1, paddingTop: 10 },
  centre: { textAlign: 'center' },
});
