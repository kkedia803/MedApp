import { Text, View } from 'react-native';

import { Message } from '@/components/message';
import { useTheme } from '@/theme/use-theme';

import type { Medicine } from './medicines-api';
import { type StockMedicine, stockNotes } from './stock';

type Props = {
  medicine: StockMedicine & Pick<Medicine, 'quantity' | 'expiryDate' | 'active'>;
  /** Today's date in the medicine owner's time zone. */
  today: string;
};

/**
 * How much is left and when it expires. Quiet text while all is well; a small coloured
 * label when something needs doing.
 */
export function StockNotes({ medicine, today }: Props) {
  const { colors, typography, spacing, radii } = useTheme();

  return stockNotes(medicine, today).map((note) =>
    note.tone === 'normal' ? (
      <Message key={note.text} tone="muted" style={typography.caption}>
        {note.text}
      </Message>
    ) : (
      <View
        key={note.text}
        style={{
          alignSelf: 'flex-start',
          paddingHorizontal: spacing.sm,
          paddingVertical: 2,
          borderRadius: radii.pill,
          backgroundColor: note.tone === 'bad' ? colors.missedSurface : colors.soft,
        }}>
        <Text
          style={[typography.caption, { color: note.tone === 'bad' ? colors.dangerText : colors.onSoft }]}>
          {note.text}
        </Text>
      </View>
    ),
  );
}
