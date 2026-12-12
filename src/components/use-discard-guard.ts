import { usePreventRemove } from 'expo-router';
import { Alert } from 'react-native';

/** Asks before Close or Android Back throws away what was typed. */
export function useDiscardGuard(unsaved: boolean) {
  usePreventRemove(unsaved, ({ repeat }) => {
    Alert.alert('Discard your changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: repeat },
    ]);
  });
}
