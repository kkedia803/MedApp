import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  FlatList,
  type HostInstance,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { LabeledField } from '@/components/labeled-field';
import { Message } from '@/components/message';
import { Title } from '@/components/title';
import { useTheme } from '@/theme/use-theme';

import { searchTimeZones } from './time-zones';

// Android ignores focus requests while the modal is still sliding away.
export const REFOCUS_DELAY_MS = 500;

function focusForScreenReader(target: HostInstance | null) {
  if (target) AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
}

type Props = {
  value: string;
  onChange: (timeZone: string) => void;
  error?: string;
  disabled?: boolean;
};

export function TimeZonePicker({ value, onChange, error, disabled }: Props) {
  const t = useStrings();
  const { colors, typography, spacing, radii, minTouchTarget } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const heading = useRef<HostInstance>(null);
  const trigger = useRef<HostInstance>(null);
  const refocus = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(refocus.current), []);

  // Selection, Close and Android Back all end here.
  function close() {
    setOpen(false);
    setQuery('');
    refocus.current = setTimeout(() => focusForScreenReader(trigger.current), REFOCUS_DELAY_MS);
  }

  return (
    <View style={{ gap: spacing.xs }}>
      <Pressable
        ref={trigger}
        accessibilityRole="button"
        accessibilityLabel={t.profile.timeZoneLabel(value)}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          borderWidth: 1,
          borderRadius: radii.control,
          backgroundColor: colors.surface,
          borderColor: error ? colors.dangerText : colors.border,
        }}>
        <Message tone="muted" style={typography.caption}>
          {t.profile.timeZone}
        </Message>
        <Message style={typography.doseName}>{value || t.profile.chooseTimeZone}</Message>
      </Pressable>
      {error && <Message tone="error">{error}</Message>}

      <Modal
        visible={open}
        animationType="slide"
        onShow={() => focusForScreenReader(heading.current)}
        onRequestClose={close}>
        <SafeAreaView
          style={[
            styles.fill,
            { backgroundColor: colors.background, padding: spacing.lg, gap: spacing.md },
          ]}>
          <Title ref={heading}>{t.profile.chooseTimeZone}</Title>
          <Button label={t.common.close} variant="secondary" onPress={close} />
          <LabeledField
            label={t.profile.searchTimeZones}
            placeholder={t.profile.cityOrRegion}
            autoCorrect={false}
            value={query}
            onChangeText={setQuery}
          />
          <FlatList
            data={searchTimeZones(query)}
            keyExtractor={(zone) => zone}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Message tone="muted">{t.profile.noTimeZone}</Message>}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: item === value }}
                onPress={() => {
                  onChange(item);
                  close();
                }}
                style={[
                  styles.row,
                  { minHeight: minTouchTarget, paddingVertical: spacing.md },
                  { borderColor: colors.border },
                ]}>
                <Message>{item === value ? `✓ ${item}` : item}</Message>
              </Pressable>
            )}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
});
