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
        accessibilityLabel={`Time zone, ${value || 'not chosen'}. Change`}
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
          Time zone
        </Message>
        <Message style={typography.doseName}>{value || 'Choose time zone'}</Message>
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
          <Title ref={heading}>Choose time zone</Title>
          <Button label="Close" variant="secondary" onPress={close} />
          <LabeledField
            label="Search time zones"
            placeholder="City or region"
            autoCorrect={false}
            value={query}
            onChangeText={setQuery}
          />
          <FlatList
            data={searchTimeZones(query)}
            keyExtractor={(zone) => zone}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Message tone="muted">No matching time zone.</Message>}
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
