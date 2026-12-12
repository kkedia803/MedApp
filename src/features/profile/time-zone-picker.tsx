import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { LabeledField } from '@/components/labeled-field';
import { Message } from '@/components/message';
import { useTheme } from '@/theme/use-theme';

import { searchTimeZones } from './time-zones';

type Props = {
  value: string;
  onChange: (timeZone: string) => void;
  error?: string;
  disabled?: boolean;
};

export function TimeZonePicker({ value, onChange, error, disabled }: Props) {
  const { colors, spacing, minTouchTarget } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  function close() {
    setOpen(false);
    setQuery('');
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <Message>Time zone</Message>
      <Button
        label={value || 'Choose time zone'}
        accessibilityLabel={`Time zone, ${value || 'not chosen'}. Change`}
        variant="secondary"
        disabled={disabled}
        onPress={() => setOpen(true)}
      />
      {error && <Message tone="error">{error}</Message>}

      <Modal visible={open} animationType="slide" onRequestClose={close}>
        <SafeAreaView
          style={[
            styles.fill,
            { backgroundColor: colors.background, padding: spacing.lg, gap: spacing.md },
          ]}>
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
