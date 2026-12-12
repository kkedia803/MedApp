import { useState } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/theme/use-theme';

import { Button } from './button';
import { Choice } from './choice';

type Props = {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
};

/** A button showing the current choice, which opens the others underneath. */
export function SelectField({ label, value, options, onChange, disabled }: Props) {
  const { spacing } = useTheme();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value)?.label ?? 'Choose';

  return (
    <View style={{ gap: spacing.sm }}>
      <Button
        label={`${label}: ${selected} ▾`}
        accessibilityLabel={`${label}, ${selected}. Change`}
        variant="secondary"
        disabled={disabled}
        onPress={() => setOpen((current) => !current)}
      />
      {open &&
        options.map((option) => (
          <Choice
            key={option.value}
            role="radio"
            label={option.label}
            checked={option.value === value}
            disabled={disabled}
            onPress={() => {
              setOpen(false);
              onChange(option.value);
            }}
          />
        ))}
    </View>
  );
}
